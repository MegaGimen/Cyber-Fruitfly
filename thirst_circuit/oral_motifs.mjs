// Reconstruct Clavicle and Quasimodo with their own MaleCNS v1 identities.
// Existing MN8 and aSP22 axons have one recipient, including during courtship.
import data from './oral_motifs.json' with { type: 'json' }
import motor from '../motor/oral.json' with { type: 'json' }
import partners from './engagement.json' with { type: 'json' }
import { mealNL } from '../endocrine/hydration.mjs'
const { exp, min, max, abs } = Math
export const oralMotifBase = data.base
export const oralMotifEnd = data.base + data.nodes.length
export const motifIds = data.nodes.map((r) => r.idx)
const phg = data.nodes.flatMap((r, j) =>
  r.mods.includes('lumen') ? [[j + data.base, r.type, r.bodyId]] : [],
)
const sensory = new Set(phg.map((x) => x[1]))
export const isLuminal = (t) => sensory.has(t)
const full = new Map(data.counts.map(([i, , n]) => [i, n]))
const jaw = new Map()
const slots = new Map()
for (const [slot, i, body] of data.jaw) {
  const x = data.nodes[i - data.base]
  if (x.bodyId !== body || partners.groups.jaw[slot] !== x.idx || x.type !== 'GNG120')
    throw Error('Roundtree owner')
  slots.set(i, slot)
  jaw.set(slot, i)
}
export const roundtreeSites = data.jaw
export const sharedRoundtree = (slot) => jaw.has(slot)
export const jawOwner = (i) => slots.get(i)
export function motifState() {
  return { jaw: new Float64Array(partners.groups.jaw.length), water: 0, sugar: 0, volumeNL: 0 }
}
export function addOralMotifs(core) {
  if (core.nodes.length !== data.base) throw Error('Oral motif start offset')
  const nodes = core.nodes.concat(data.nodes)
  for (const key of ['idx', 'bodyId'])
    if (new Set(nodes.map((r) => r[key])).size !== nodes.length) throw Error('Duplicate taste membrane')
  const assigned = new Set(core.edges.map(([i, j]) => i * nodes.length + j))
  for (const [i, j, n] of [...data.edges, ...data.toCore]) {
    const k = i * nodes.length + j
    if (assigned.has(k) || i === j || n <= 0 || !full.has(j)) throw Error('Duplicate taste connection')
    assigned.add(k)
  }
  return { ...core, nodes, edges: core.edges.concat(data.edges) }
}
export function registerOralMotifs(g) {
  const rows = (g.motifRows = Array(g.n).fill(null))
  for (const [j, body, n] of data.counts) {
    if (g.nodes[j].bodyId !== body || g.inSum[j] > n || !(n > 0)) throw Error('Bad taste receiving load ' + j)
    if (j >= data.base) g.dendriticLoad[j] = n
  }
  for (const [i, j, n] of data.toCore) {
    if (i < data.base || j >= data.base || g.incoming[j].some(([k]) => k === i))
      throw Error('Duplicate oral feedback ' + j)
    ;(rows[j] ??= []).push([i, g.nodes[i].sign * n])
  }
  for (const [i, j, n] of data.movedJaw) {
    if (!slots.has(i) || !rows[j].some(([src, w]) => src === i && w === n))
      throw Error('Missing shared jaw projection')
  }
}
// The bolus is a real mixture sampled before the next pump cycle.
// Estimate aqueous ligand occupancy from dissolved solute in this chamber.
// The reference density and partial specific volume follow habitat/target.
export function pharyngealSample(c, a, cut, waterResponse) {
  const q = c.motif,
    d = a?.digest
  q.volumeNL = (d?.volume ?? 0) * mealNL
  q.water = 0
  q.sugar = 0
  if (!d?.cavity || q.volumeNL <= 0 || cut.taste || cut.priorOralMotifs || cut.noMalePharynx) return
  const filled = min(1, q.volumeNL / d.cavity.chamberNL)
  const mol = max(0, 1 - d.waterNL / q.volumeNL) / (0.00062 * 342.3)
  if (!cut.noMalePhWater) q.water = filled * waterResponse(mol, cut)
  if (!cut.noMalePhSugar) q.sugar = filled * min(1, max(0, d.taste / d.volume))
}
export function oralSensorCurrents(c, out, cut, blocked) {
  for (const [i, type] of phg) {
    out[i] =
      cut[type] || blocked(i) || cut.priorOralMotifs
        ? 0
        : type === 'PhG3' || type === 'PhG4'
          ? c.motif.water
          : c.motif.sugar
  }
}
// Match the signed current and active conductance convention of restraint.mjs.
// Do not re-normalize surviving synapses after a cut.
export function fromMotif(g, j, v, original, cut) {
  if (cut.priorOralMotifs || cut.noMotifOutput) return original
  const row = g.motifRows[j]
  let charge = 0,
    open = 0
  for (let k = 0; k < row.length; k++) {
    const [i, w] = row[k]
    const current = v[i] * w
    charge += current
    open += abs(current)
  }
  return open ? (original * full.get(j) + charge) / (full.get(j) + open) : original
}
const spread = data.motor.map(([slot, id, n]) => {
  const m = motor.cells[motor.groups.spread[slot]]
  if (m[0] !== id || m[1] !== 'MN8') throw Error('MN8 organ identity')
  return { slot, id, n, rows: data.toSpread.filter((r) => r[1] === slot) }
})
export function innervateSpread(c, organ, cut, blocked) {
  if (!organ?.spread || cut.priorOralMotifs || cut.noMotifOutput) return
  for (const { slot, id, n, rows } of spread) {
    let extra = 0,
      open = 0
    for (let k = 0; k < rows.length; k++) {
      const [i, , weight] = rows[k]
      const amount = weight * c.g.nodes[i].sign * c.v[i]
      extra += amount
      open += abs(amount)
    }
    if (cut.MN8 || blocked?.has(id)) organ.spread[slot] = 0
    else if (open) organ.spread[slot] = (organ.spread[slot] * n + extra) / (n + open)
  }
  // Same seal mechanics as OralFeedback.input. No independent motor command.
  const conductance = organ.spread.reduce((s, x) => s + max(0, x), 0)
  organ.gate = 1 - exp(-min(12, conductance))
}
