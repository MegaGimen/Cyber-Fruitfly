// References and model limits in essay.md 9.115. ORN to lPN uses measured
// contacts. Later population couplings are functional hypotheses.
import graph from './antennal.json' with { type: 'json' }
import { clip } from '../motor/connect.mjs'
import { hour } from './time.mjs'
const { tanh, exp, expm1, max, min, cos, sin, hypot } = Math
const relax = (x, y, dt, tau) => x + (y - x) * -expm1(-dt / tau)
function projection(group, x) {
  let s = 0
  for (const n of group.contacts) s += tanh((n * x) / 1200)
  return s / group.contacts.length
}
// Matched stationary exposure for the history-only comparison.
export function adapt(value, concentration, seconds, cut = {}) {
  const signal = cut.Or65a ? 0 : projection(graph.DL3, concentration / (0.2 + concentration))
  return relax(value, signal, seconds, 12 * hour)
}
export function initializeRival(a, initial) {
  // Contact hydrocarbon and volatile emission are separate body properties.
  const source = Number(a.sex === 'M')
  a.coat = { cva: initial.cva ?? source, tricosene: initial.tricosene ?? source }
  a.rival = {
    exposure: adapt(0, initial.background ?? 0, min(a.age, initial.exposureHours * hour || 0)),
    da1: 0,
    gr: 0,
    cap: 0,
    map: 0,
    adaptation: 0,
    arousal: 0,
    force: 0,
    strikes: 0,
    contacts: 0,
  }
}
// Antennal exposure and leg reach are local. No other animal's neural
// state, identity or sex is passed to our premotor pools.
export function sampleRival(s, coat, d, forward) {
  s.cva += coat.cva * exp(-d / 4)
  s.tricosene = max(s.tricosene, coat.tricosene * clip((3 - d) / 1.28) * clip(1.5 * forward))
}
export function rivalry(a, s, dt, cut) {
  const n = a.rival,
    b = a.brain
  if (a.sex !== 'M') return
  const c = cut.cVA ? 0 : s.cva
  n.exposure = adapt(n.exposure, c, dt, cut)
  n.da1 = relax(n.da1, cut.Or67d ? 0 : projection(graph.DA1, c / (0.24 + c)), dt, 0.055)
  n.gr = relax(n.gr, cut.Gr32a ? 0 : s.tricosene, dt, s.tricosene > n.gr ? 0.025 : 0.32)
  const suppression = exp(-4 * n.exposure)
  const activation = clip(0.58 * n.da1 + 0.9 * n.gr) * suppression
  n.cap = relax(n.cap, cut.CAP ? 0 : activation, dt, 0.095)
  // Tarsal 7-T input biases the competition against male courtship.
  const gain = exp((-dt * n.gr) / 0.022)
  b.P1 *= gain
  b.pip *= gain
  // Effective Tk-like gain. Each nervous system supplies its own filtered
  // spontaneous activity. Loading after contact also reaches its next bout.
  const tonic = clip(0.38 + 0.38 * n.cap + 2 * b.spontaneous + 1.6 * b.environment.arousal - 0.35 * b.alarm)
  n.arousal = relax(n.arousal, cut.Tk ? 0 : tonic, dt, 0.18)
  const gainMAP = 0.32 + 1.05 * n.arousal
  const current = n.cap * n.gr * (0.74 + 1.15 * n.da1) * gainMAP
  n.map = relax(n.map, cut.MAP ? 0 : clip((current - 0.45 + 1.3 * n.map - 4.4 * n.adaptation) * 5), dt, 0.018)
  n.adaptation = relax(
    n.adaptation,
    n.map + 0.25 * n.force * (a.mech.otherContact ?? 0),
    dt,
    0.65 / (1 + 6 * n.map),
  )
}
// Ground traction provides the forward impulse. Existing contact mechanics
// determine whether it reaches a neighbour. Thresholds below only count events.
export function recruit(a, dt, cut) {
  const n = a.rival
  if (a.sex !== 'M') return
  const b = a.brain,
    p = a.drive
  const support = a.physical.support * p.capacity * (1 - a.socialPressure)
  const approach = n.cap * support
  p.gait = clip(p.gait + 0.48 * approach)
  const steer = approach * b.visual * (cut.DNa02 ? 0 : 1)
  p.left += max(0, steer)
  p.right += max(0, -steer)
  const before = n.force
  n.force = relax(n.force, cut.strikeMuscle ? 0 : n.map * support, dt, 0.022)
  const impulse = dt * 420 * n.force
  a.body.vx += impulse * cos(a.yaw)
  a.body.vy += impulse * sin(a.yaw)
  if (n.force > 0.32 && before <= 0.32) n.strikes++
}
