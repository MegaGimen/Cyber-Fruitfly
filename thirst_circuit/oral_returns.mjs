// Reciprocal partners of DNge173/174. Existing cells route currents through
// their only owner. Returning charge and conductance are evaluated together
// so adding an inactive connection cannot attenuate an unrelated stimulus.
import data from './oral_returns.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
import engagement from './engagement.json' with { type: 'json' }
import launch from './recruitment.json' with { type: 'json' }
const { abs } = Math
export const returnBase = data.base,
  returnEnd = returnBase + data.nodes.length
export const returnIDs = data.nodes.map((x) => x.idx)
export const returnTouch = data.touch
const jaw = data.registeredElsewhere.find((q) => q.owner === 'jaw')
const flight = data.registeredElsewhere.find((q) => q.owner === 'launch')
if (engagement.groups.jaw[jaw.slot] !== jaw.idx || launch.local[flight.slot] !== flight.idx)
  throw Error('Changed owner of a shared oral projection')
for (const [i, j, id] of returnTouch) {
  const x = data.nodes[j - returnBase]
  if (x.idx !== motor.groups.touchIN[i] || x.bodyId !== id) throw Error('Changed mechanosensory cell')
}
const out = new Map(data.targets.map((i) => [i, []]))
const inner = []
for (const edge of data.edges) {
  const [pre, post, n] = edge
  if (post >= returnBase) inner.push(edge)
  else {
    if (!out.has(post) || pre < returnBase) throw Error('Unexpected destination for recurrent taste')
    out.get(post).push([pre, n * data.nodes[pre - returnBase].sign, data.nodes[pre - returnBase].nt])
  }
}
export function addReciprocalRelays(core) {
  if (core.nodes.length !== returnBase) throw Error('SEZ offsets changed')
  const nodes = core.nodes.concat(data.nodes)
  for (const k of ['idx', 'bodyId']) {
    const used = new Set(nodes.map((x) => x[k]))
    if (used.size !== nodes.length || data.registeredElsewhere.some((e) => used.has(e[k])))
      throw Error('Duplicate oral membrane')
  }
  // Entries pointing back to existing neurons are handled in returnedDrive.
  // The original inputScale is not recomputed at rest or after a lesion.
  return { ...core, nodes, edges: core.edges.concat(inner) }
}
export function registerReturns(g) {
  g.returnRows = Array(g.n).fill(null)
  g.tactileRelay = new Uint8Array(g.n)
  for (const [, i] of returnTouch) g.tactileRelay[i] = 1
  for (const [i, n] of data.loads) {
    if (!(g.nodes[i].mods.includes('recurrentTaste') && n >= g.inSum[i] && n > 0 && g.dendriticLoad[i] === 0))
      throw Error('Incomplete oral load')
    g.dendriticLoad[i] = n
  }
  for (const [post, row] of out) {
    if (!['DNge173', 'DNge174'].includes(g.nodes[post].type) || !row.length || !g.inSum[post])
      throw Error('Unknown oral target')
    g.returnRows[post] = row
  }
}
export function newReturnSignals(n) {
  return { extra: new Float64Array(n), load: new Float64Array(n), touch: new Float64Array(n) }
}
function absent(meta, cut, ids) {
  return cut.reciprocalTaste || cut[meta.type] || ids?.has(meta.bodyId)
}
export function sampleReturnInputs(c, a, cut, ids) {
  const q = c.oralReturns
  for (const [leg, idx] of returnTouch)
    q.touch[idx] = cut.touchIN ? 0 : (a?.brain?.legs?.touchCurrent?.[leg] ?? 0)
  for (const k of data.targets) q.extra[k] = q.load[k] = 0
  for (const m of data.registeredElsewhere) {
    if (absent(m, cut, ids) || cut.externalTasteFeedback) continue
    const v =
      m.owner === 'jaw'
        ? a?.reproductive?.engagement?.terminal?.jaw?.[m.slot]
        : a?.thirstCandidate?.launch?.rate?.[m.slot]
    if (v == null || v === 0) continue
    for (const [i, w] of m.outgoing) {
      q.extra[i] += v * w * m.sign
      q.load[i] += v * w
    }
  }
}
export function returnedDrive(c, state, i, cur, den, cut) {
  if (cut.reciprocalTaste || cut.noOralReturn) return cur / den
  const q = c.oralReturns,
    row = c.g.returnRows[i]
  let current = cur + q.extra[i],
    conductance = den + q.load[i]
  for (let j = 0; j < row.length; j++) {
    const [pre, w, nt] = row[j]
    if (cut.returnTransmitter === nt) continue
    const v = state[pre]
    current += w * v
    conductance += abs(w) * v
  }
  return current / conductance
}
export function chargeOwner(c, target, owner, cut, ids) {
  const m = owner === 'jaw' ? jaw : flight
  if (absent(m, cut, ids) || cut.externalTasteFeedback) return
  let current = 0
  for (const [i, w] of m.incoming) current += w * c.v[i] * c.g.nodes[i].sign
  // These owners have different native input units: counts at the jaw
  // interneuron, anatomical input fractions in the flight preparation.
  target[m.slot] += owner === 'jaw' ? current : current / m.inputCount
}
