// Current into one set of leg premotor and motor cells. Only these
// receivers drive the joint excursion. No event, approach score, altitude
// or desired limb position is available here.
import { project as P, types, leg, gain, id, vector } from '../motor/connect.mjs'
import db from '../motor/projections.json' with { type: 'json' }
import {finishLanding} from './landing_ensemble.mjs'
import { strideRefHz } from './stride.mjs'
const { tanh, max, sqrt } = Math
const N = id.legMN.length
const bins = (pattern) =>
  Array.from({ length: 6 }, (_, k) =>
    types.legMN.flatMap((name, i) => (leg.legMN[i] === k && pattern.test(name) ? [i] : [])),
  )
const anterior = bins(/^Sternal anterior rotator MN$/),
  posterior = bins(/^Sternal posterior rotator MN$/)
const extension = bins(/^Ti extensor MN$/),
  flexion = bins(/^Ti flexor MN$/)
const tarsalUp = bins(/^Ta levator MN$/),
  tarsalDown = bins(/^Ta depressor MN$/)
const posture = id.posture.map((k) => db.cells[k])
const align = new Set([...id.posture, ...id.pre, ...id.legMN])
if (
  align.size !== id.posture.length + id.pre.length + N ||
  [2, 3].some((k) => !posterior[k].length || !anterior[k].length)
)
  throw Error('Leg membrane identity')
const relax = 1 - sqrt(1 - 0.48)
export const legPools = { anterior, posterior, extension, flexion, tarsalUp, tarsalDown }
export function jointState() {
  return {
    landPre: vector('pre'),
    landDirect: vector('legMN'),
    postureDirect: vector('legMN'),
    coxa: new Float64Array(2),
    tibial: new Float64Array(6),
    distal: new Float64Array(6),
    steps: 0,
    motorSteps: 0,
    reference: strideRefHz,
    legacy: false,
  }
}
const previous = new WeakMap()
export function bindPosture(a) {
  const l = a.brain.legs
  const q = (a.thirstCandidate.legPosture ??= jointState())
  if (!previous.has(l)) previous.set(l, l.landingDrive)
  // Thorax.activate requests the same extension later in this same step.
  // Its caller reads the already integrated motor output.
  l.landingDrive = function (land) {
    if (q.legacy) return previous.get(l).call(l, land)
    if (q.motorSteps !== 2 * q.steps) throw Error('Missing shared leg integration')
  }
}
export function unbindPosture(a) {
  const l = a.brain.legs
  if (previous.has(l)) l.landingDrive = previous.get(l)
  previous.delete(l)
}
export function preparePosture(a, cut) {
  const q = a.thirstCandidate.legPosture
  const { wings: f, legs: l } = a.brain
  q.legacy = !!(cut.oldLegPools || cut.twoJumpPools || cut.axLocalLoad)
  if (q.legacy) {
    l.postureDrive(f.long, cut)
    l.landingDrive(f.land)
    return
  }
  q.steps++
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  P['long>posture'](f.long, l.posture.fill(0))
  for (let i = 0; i < l.posture.length; i++) {
    const target = posture[i]
    l.posture[i] =
      cut.posture || cut[target[1]] || ids?.has(target[0])
        ? 0
        : max(0, tanh((l.posture[i] * gain.posture[i]) / 145))
  }
  // The rate unit here is the same one used for the existing descending
  // contributions to the 5 ms leg network, not a measured maximal MN rate.
  P['posture>legMN'](l.posture, q.postureDirect.fill(0), strideRefHz)
  q.landPre.fill(0)
  q.landDirect.fill(0)
  if (!cut.landing && !cut.noLegDescent) {
    if (!cut.noLandingPre) P['land>pre'](f.land, q.landPre, strideRefHz)
    if (!cut.noLandingDirect) P['land>legMN'](f.land, q.landDirect, strideRefHz)
  }
  if(a.thirstCandidate.wingPower?.descent)finishLanding(a,cut,q)
  // Retire the two former parallel readouts even after a reversible cut.
  l.postureMN.fill(0)
  l.landing.fill(0)
}
function average(mn, slots, maximum) {
  if (!slots.length) return 0
  let v = 0
  for (const i of slots) v += mn[i]
  return v / (maximum * slots.length)
}
// Unit-normalized opposing motor pools. The geometry and joint gains
// are approximations. These are physical readouts of the actual combined
// firing rates, never separate landing- or takeoff-only MN activities.
export function articulate(l, q, maximum) {
  if (q.legacy) return
  const y = l.mn
  q.motorSteps++
  for (let j = 0; j < 6; j++) {
    const tibia = average(y, extension[j], maximum) - average(y, flexion[j], maximum)
    const tarsus = average(y, tarsalUp[j], maximum) - average(y, tarsalDown[j], maximum)
    q.tibial[j] = tibia
    q.distal[j] = tarsus
    const reach = tarsalUp[j].length ? (tibia + tarsus) / 2 : tibia
    l.extension[j] = max(0, reach)
    if (j === 2 || j === 3) {
      const twist = average(y, posterior[j], maximum) - average(y, anterior[j], maximum)
      q.coxa[j - 2] = twist
      l.lean[j - 2] += relax * (twist - l.lean[j - 2])
    }
  }
}
