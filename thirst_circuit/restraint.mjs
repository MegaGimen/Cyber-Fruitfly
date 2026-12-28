// Pool et al. (2014), figures 5 and 8. DSOG1 is tonically active.
// The two-hop partners are anatomical candidates, not functional labels.
// All inputs use the registered neuron in the same male specimen.
import db from './restraint.json' with { type: 'json' }
import display from './display.json' with { type: 'json' }
import care from './maintenance.json' with { type: 'json' }
import oral from '../motor/oral.json' with { type: 'json' }
import engagement from './engagement.json' with { type: 'json' }
export const restraintBase = db.base
export const restraintEnd = db.base + db.nodes.length
export const restraintIds = db.nodes.map(x => x.idx)
const { tanh, abs } = Math
const full = new Map(db.counts.map(([i, , n]) => [i, n]))
const shared = { compete: new Map(), legRelay: new Map() }
for (const [name, slot, index, bodyId] of db.shared) {
  const x = db.nodes[index - db.base]
  const owner = name === 'compete' ? care : display
  if (x.bodyId !== bodyId || owner.groups[name][slot] !== x.idx || shared[name].has(slot))
    throw Error('Competing owners of DSOG1 or its relay')
  shared[name].set(slot, index)
}
export const restraintCompete = shared.compete
export const restraintDisplay = shared.legRelay
const reference = engagement.reference.referenceHz
export const dsogTone = Math.atanh(17 / reference)
const MN11 = db.empty.map(([idx, id, count], k) => {
  if (oral.groups.empty[k] !== idx || oral.cells[idx][0] !== id || !count)
    throw Error('Changed owner of the male compression neuron')
  return { count, id, row: [] }
})
for (const [i, k, n] of db.toCompression) MN11[k].row.push([i, n * db.nodes[i - db.base].sign])

export function addRestraint(core) {
  if (core.nodes.length !== db.base) throw Error('Restraint offsets changed')
  const nodes = core.nodes.concat(db.nodes)
  for (const k of ['bodyId', 'idx'])
    if (new Set(nodes.map(x => x[k])).size !== nodes.length) throw Error('Duplicate feeding membrane')
  const seen = new Set(core.edges.map(([i, j]) => i * nodes.length + j))
  for (const [i, j, n] of db.edges) {
    const p = i * nodes.length + j
    if (i === j || n <= 0 || seen.has(p) || !full.has(j)) throw Error('Inconsistent DSOG1 input')
    seen.add(p)
  }
  return { ...core, nodes, edges: core.edges.concat(db.edges) }
}
export function registerRestraint(g) {
  g.dsog = new Uint8Array(g.n)
  g.extensionRows = Array(g.n).fill(null)
  for (const j of db.dsog) {
    if (!['DNg70', 'DNg98'].includes(g.nodes[j].type) || g.nodes[j].sign !== -1)
      throw Error('Unknown tonic neuron')
    g.dsog[j] = 1
  }
  for (const [i, id, count] of db.counts) {
    if (g.nodes[i].bodyId !== id || g.inSum[i] > count || !count || g.dendriticLoad[i])
      throw Error('Unexpected DSOG1 input load ' + i)
    if (g.nodes[i].type === 'MN9') g.extensionRows[i] = []
    else g.dendriticLoad[i] = count
  }
  for (const [i, j, n] of db.toExtension) {
    if (!g.extensionRows[j] || g.incoming[j].some(([k]) => k === i)) throw Error('Duplicate MN9 current')
    g.extensionRows[j].push([i, n * g.nodes[i].sign])
  }
}
// Same active-conductance model as recipient_loads. The pre-existing
// receptor-to-motor path keeps its original scale in the silent condition.
function receive(old, links, n, rates) {
  let q = 0, open = 0
  for (let j = 0; j < links.length; j++) {
    const [i, w] = links[j]
    const amount = rates[i] * w
    q += amount
    open += abs(amount)
  }
  return open ? (old * n + q) / (n + open) : old
}
export function extensionInput(g, i, v, regular, cut) {
  return cut.restraintExtension ? regular : receive(regular, g.extensionRows[i], full.get(i), v)
}
// The pharynx has already supplied this tick's pressure input to the
// male MN11 array. Female neurons remain in their separate pump model.
// Apply additional male projections before combining dimensionless force.
export function compressionInput(c, organ, cut, blocked) {
  if (!organ?.empty || cut.restraintCompression) return
  let target = 0
  for (let k = 0; k < MN11.length; k++) {
    const { count, id, row } = MN11[k]
    const raw = blocked?.has(id) || cut.MN11 ? 0 : receive(organ.empty[k], row, count, c.v)
    organ.empty[k] = raw
    target += tanh(raw)
  }
  organ.compression = target / MN11.length
}
export function publishRestraint(c, a, cut) {
  if (c.maintenance)
    for (const [slot, i] of restraintCompete) c.maintenance.compete[slot] = cut.crossGroom ? 0 : c.v[i]
  const x = a?.thirstCandidate?.court?.display
  if (x) for (const [slot, i] of restraintDisplay) x.legRelay[slot] = cut.legRelay ? 0 : c.v[i]
}

// Both endpoints are already registered. Sample the same male receptor
// activity that directly reaches oral.empty. No second receptor dynamics.
const organRows = []
const touched = new Set()
for (const [group, links] of Object.entries(db.organ)) {
  for (const [slot, id, post, n, sign] of links) {
    const src = oral.groups[group][slot], [body, type] = oral.cells[src]
    if (id !== body || full.get(post) == null || n <= 0 || sign !== 1)
      throw Error('Unknown male mechanosensory projection')
    touched.add(post)
    organRows.push({ group, slot, id, post, w: sign * n, type })
  }
}
export function sampleOralOrgan(c, organ, cut, ids) {
  const q = c.restraintSensory
  for (const i of touched) q[i] = 0
  if (cut.noRestraintSense || !organ) return
  for (let k = 0; k < organRows.length; k++) {
    const row = organRows[k]
    if (row.group === 'pharynx' ? (cut.noRestraintPharynx || cut.aPhM)
      : (cut.noRestraintBristle || cut.labellarTouch)) continue
    if (cut[row.type] || ids?.has(row.id)) continue
    const activity = organ[row.group]?.[row.slot]
    if (activity) q[row.post] += activity * row.w
  }
}
