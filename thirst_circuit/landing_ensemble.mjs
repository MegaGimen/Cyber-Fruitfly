import {sendMoon} from './moon_returns.mjs'
// Landing DN convergence, Liessem et al. preprint 10.64898/2025.12.13.693955.
// No cue label, object or limb target. Signals on previously registered
// cells are read from their owners; incoming charge reaches the same
// membrane before its nonlinearity.
import map from './landing_ensemble.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
import thorax from './wing_power.json' with { type: 'json' }
import court from './engagement.json' with { type: 'json' }
const units = map.cells,
  N = units.length
const pools = {
  land: motor.groups.land,
  relay: thorax.groups.relay,
  arm: court.groups.arm,
  asp: court.groups.asp,
}
const indices = Array.from(units.keys())
const shared = { land: [], relay: [], arm: [], asp: [] }
for (const [j, u] of units.entries()) {
  const [name, slot] = u.owner
  if (name === 'local') continue
  if (pools[name]?.[slot] !== u.idx) throw Error('Landing owner ' + u.body)
  shared[name].push([slot, j])
}
const relaySlot = new Int16Array(pools.relay.length).fill(-1)
const armSlot = new Int16Array(pools.arm.length).fill(-1)
for (const [slot, j] of shared.relay) relaySlot[slot] = j
for (const [slot, j] of shared.arm) armSlot[slot] = j
const projection = Object.fromEntries(
  Object.entries(map.edges).map(([name, edge]) => {
    const src = Uint16Array.from(edge, (r) => r[0]),
      dst = Uint16Array.from(edge, (r) => r[1])
    const signed = Float64Array.from(edge, ([j, , n]) => n * (name === 'eye' ? 1 : units[j].sign))
    if (edge.reduce((s, r) => s + r[2], 0) !== map.contacts[name]) throw Error('Landing edge load')
    if (name === 'eye')
      for (const i of src) if (motor.cells[motor.groups.loom[i]][1] !== 'LPLC4') throw Error('LPLC4 owner')
    return [
      name,
      (v, y, scale = 1) => {
        for (let i = 0; i < src.length; i++) y[dst[i]] += v[src[i]] * signed[i] * scale
      },
    ]
  }),
)
const isCore = (c) => c.type === 'IN12A001' || c.type === 'IN12B018'
const ps = indices.filter((j) => units[j].type === 'PS058')
const dn = indices.filter((j) => !isCore(units[j]) && units[j].type !== 'PS058')
const core = indices.filter((j) => isCore(units[j]))
if (ps.length !== 2 || dn.length !== 19 || core.length !== 10 || new Set(units.map((x) => x.idx)).size !== N)
  throw Error('Landing cell census')
const vec = () => new Float64Array(N)
export const landingState = () => ({
  rate: vec(),
  input: vec(),
  eye: vec(),
  intermediate: vec(),
  descending: vec(),
  output: vec(),
  disabled: new Uint8Array(N),
  steps: 0,
  cycles: 0,
  bypass: true,
})
function chemical(q, j, previous) {
  const x = q.input[j],
    load = units[j].load
  return x ? (previous * load + x) / (load + Math.abs(x)) : previous
}
function integrate(q, j) {
  const v = chemical(q, j, 0)
  q.rate[j] = q.disabled[j] ? 0 : q.rate[j] + 0.48 * (Math.max(0, Math.tanh(v)) - q.rate[j])
}
export function receiveLanding(a, f, cut) {
  const t = a.thirstCandidate,
    q = t.wingPower.descent
  q.bypass = !!(cut.noLandingEnsemble || cut.oldLegPools || cut.twoJumpPools || cut.axLocalLoad)
  if (q.bypass) return
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  for (let j = 0; j < N; j++) {
    const cell = units[j]
    q.disabled[j] = +!!(
      cut[cell.type] ||
      ids?.has(cell.body) ||
      (cell.group === 19871 && cut.DNg19871) ||
      cut.landing ||
      cut.flight
    )
  }
  q.steps++
  q.eye.fill(0)
  q.input.fill(0)
  q.intermediate.fill(0)
  if (!cut.blind && !cut.LPLC4 && !cut.noEnsembleEye) projection.eye(f.expanding, q.eye)
  q.input.set(q.eye)
  for (const j of ps) integrate(q, j)
  if (!cut.noPS058Output) projection.visualRelay(q.rate, q.intermediate)
  for (const j of dn) q.input[j] += q.intermediate[j]
  sendMoon(q,f,'dn',cut)
  const state = t.wingPower.landingState
  for (const [slot, j] of shared.land) {
    // These are the remaining optic and PS058 inputs only. The separate
    // tactile, wind and swerve projections must retain their own scale.
    if (state && !state.bypass) q.input[j] *= state.gain[slot]
    f.buf.land[slot] = chemical(q, j, f.buf.land[slot])
  }
}
export function landingInterneurons(a, f, cut) {
  const t = a.thirstCandidate,
    q = t.wingPower.descent
  if (q.bypass) return
  const z = a.reproductive.engagement?.terminal
  for (const [slot, j] of shared.land) {
    if (q.disabled[j]) f.land[slot] = 0
    q.rate[j] = f.land[slot]
  }
  for (const [slot, j] of shared.asp)
    q.rate[j] = q.disabled[j] || !z || cut.noAspLanding ? 0 : z.trace.arm[slot]
  // The male aSP22-to-arm neurons are integrated once, after the
  // walking step. Their outputs have one interval of delay, also on the
  // foreleg contacts. A female has no aSP22 input or male arm solver.
  if (z) for (const [slot, j] of shared.arm) q.rate[j] = q.disabled[j] ? 0 : z.arm[slot]
  for (const j of dn) {
    const owner = units[j].owner[0]
    if (owner === 'local' || (!z && owner === 'arm')) integrate(q, j)
  }
  q.descending.fill(0)
  if (!cut.noEnsembleCore) projection.core(q.rate, q.descending)
  sendMoon(q,f,'motor',cut)
  for (const j of core) {
    q.input[j] = q.descending[j]
    const owner = units[j].owner[0]
    if (owner === 'local' || (!z && owner === 'arm')) integrate(q, j)
  }
}
export function relayInput(q, j, v) {
  const i = relaySlot[j]
  return !q || q.bypass || i < 0 ? v : chemical(q, i, v)
}
export function armInput(q, j, v) {
  const i = armSlot[j]
  return !q || q.bypass || i < 0 ? v : chemical(q, i, v)
}
export function finishLanding(a, cut, joint) {
  const t = a.thirstCandidate,
    m = t.wingPower,
    q = m.descent
  if (!q || q.bypass) return
  if (q.steps !== q.cycles + 1) throw Error('Missing landing sample')
  q.cycles++
  for (const [slot, j] of shared.relay) q.rate[j] = q.disabled[j] ? 0 : m.relay[slot]
  const x = q.output
  x.set(q.rate)
  if (cut.noEnsembleAxons || cut.noLegDescent || cut.landing || cut.flight) {
    x.fill(0)
    return
  }
  for (const j of core) if (cut.noCoreExtra || cut.noCoreGroup === units[j].group) x[j] = 0
  if (cut.noAdditionalDirect) for (const j of dn) x[j] = 0
  const scale = joint.reference
  if (!cut.noLandingPre) projection.pre(x, joint.landPre, scale)
  if (!cut.noLandingDirect) {
    projection.legMN(x, joint.landDirect, scale)
    if (!a.reproductive.engagement?.terminal) projection.femaleMN(x, joint.landDirect, scale)
  }
}
export const landingCells = units
