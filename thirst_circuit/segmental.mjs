// One live membrane per leg MN. Keep the original leg kinetics and the
// two five-millisecond updates, summing currents before the nonlinearity.
import { articulate, bindPosture, unbindPosture } from './leg_posture.mjs'
import { rotatorInput } from './takeoff.mjs'
import front from '../motor/grooming.json' with { type: 'json' }
import back from '../motor/thoracic-groom.json' with { type: 'json' }
import locomotor from '../motor/projections.json' with { type: 'json' }
import { project as P, gain, leg, types, mean } from '../motor/connect.mjs'
import { forePositions } from './engagement.mjs'
const { max, tanh, expm1 } = Math
const flex = types.legMN.map((t) => /flexor|anterior rotator|promotor/.test(t))
const place = new Map(locomotor.groups.legMN.map((id, j) => [id, j]))
const coords = (group) => group.groups.motor.map((i) => place.get(i))
const aMN = coords(front),
  pMN = coords(back)
const N = locomotor.groups.legMN.length
const info = locomotor.groups.legMN.map((t) => locomotor.cells[t])
const sector = new Int8Array(N),
  ordinal = new Int16Array(N),
  fore = new Int16Array(N).fill(-1)
for (const [j, i] of aMN.entries()) {
  sector[i] = 1
  ordinal[i] = j
}
for (const [j, i] of pMN.entries()) {
  sector[i] = 2
  ordinal[i] = j
}
for (const [j, i] of forePositions.entries()) fore[i] = j
if (new Set([...aMN, ...pMN]).size !== aMN.length + pMN.length || [...aMN, ...pMN].some((i) => i == null))
  throw Error('leg motor identity mismatch')
const t1Counts = [0, 0]
for (const i of forePositions) t1Counts[leg.legMN[i]]++
const normalization = 60
const relax = -expm1(-0.005 / 0.07)
// The firing rate remains positive for a few milliseconds after drive
// wanes. A normal-size rate divided by the last subnormal conductance
// can overflow. Keep the original ordering when the quotient is finite.
// In the extreme range multiply by a bounded fractional contribution.
export function allocatedRate(rate, drive, total) {
  if (drive <= 0 || total === 0) return 0
  if (total <= rate / (Number.MAX_VALUE / 2)) return rate * (drive / total)
  return (rate / total) * drive
}
function motor(a, cut) {
  const { pre, pIn, mn, mIn, r, alt, sense, rate } = this
  const z = a.reproductive.engagement?.terminal
  const clean = a.clean
  const joint = a.thirstCandidate.legPosture
  const block = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  P['cpg>pre'](r, pIn.fill(0))
  P['rhythmIN>pre'](this.aux, pIn)
  P['rhythmDN>pre'](alt, pIn)
  P['legCS>pre'](sense, pIn, 0.5)
  for (let j = 0; j < pre.length; j++) {
    if (!joint.legacy) pIn[j] += joint.landPre[j]
    const x = (pIn[j] * gain.pre[j]) / 130 - 1
    pre[j] += 0.42 * ((x > 0 && !cut.legPremotor ? 35 * tanh(x / 35) : 0) - pre[j])
  }
  P['cpg>legMN'](r, mIn.fill(0))
  P['pre>legMN'](pre, mIn)
  P['rhythmIN>legMN'](this.aux, mIn)
  P['rhythmDN>legMN'](alt, mIn)
  P['legCS>legMN'](sense, mIn, 0.75)
  if (!joint.legacy)
    for (let i = 0; i < mn.length; i++) mIn[i] += joint.landDirect[i] + joint.postureDirect[i]
  rotatorInput(a, cut, mIn, joint.legacy || cut.oldRotatorUnit ? 1 : joint.reference)
  rate.fill(0)
  if (z) z.forceSum.fill(0)
  for (let i = 0; i < mn.length; i++) {
    const k = leg.legMN[i]
    const q = fore[i]
    const extra = z && q >= 0 ? z.fore[q] * 35 : 0
    const t = sector[i]
    const pool = t === 1 ? clean.care : clean.back
    const j = ordinal[i]
    const grooming = clean.active && t && !cut.groom ? pool.buf.motor[j] * normalization : 0
    const gait = (mIn[i] * gain.legMN[i]) / 110
    const reach = (extra * gain.legMN[i]) / 110
    const input = gait + reach + grooming - 1
    mn[i] += 0.54 * ((input > 0 ? normalization * tanh(input / normalization) : 0) - mn[i])
    if (cut.legMN || cut.leg === k || block?.has(info[i][0])) mn[i] = 0
    rate[k] += mn[i] * (flex[i] ? 1 : 0.4)
    // The posture actuators sample the same recruited units. Decomposing
    // the positive synaptic drive among joint axes is a force approximation.
    if ((z && q >= 0) || (clean.active && t)) {
      const denom = max(0, gait) + max(0, reach) + max(0, grooming)
      if (clean.active && t) pool.motor[j] = allocatedRate(mn[i], grooming, denom) / normalization
      if (z && q >= 0) z.forceSum[k] += allocatedRate(mn[i], reach, denom)
    }
  }
  articulate(this, joint, normalization)
  if (z)
    for (let j = 0; j < 2; j++) {
      const torque = tanh(z.forceSum[j] / t1Counts[j] / 15)
      z.foreForce[j] += relax * (torque - z.foreForce[j])
    }
}
function force(pool, mapping, out, scale) {
  out.fill(0)
  for (let j = 0; j < mapping.length; j++) out[leg.legMN[mapping[j]] % 2] += pool.motor[j]
  for (let j = 0; j < 2; j++) out[j] = tanh(out[j] / scale)
}
export function readSweep(clean) {
  if (!clean.active) return
  const g = clean.care,
    n = clean.back
  force(g, aMN, g.load, 7.8)
  g.strength = mean(g.load)
  force(n, pMN, n.efferent, 4)
  clean.drive = max(g.strength, ...n.efferent)
}
export function unbindSegmental(a) {
  unbindPosture(a)
  delete a.brain.legs.motor
}
export function bindSegmental(a) {
  bindPosture(a)
  a.brain.legs.motor = motor.bind(a.brain.legs, a)
  const z = a.reproductive.engagement?.terminal
  if (z) z.forceSum ??= new Float64Array(2)
}
