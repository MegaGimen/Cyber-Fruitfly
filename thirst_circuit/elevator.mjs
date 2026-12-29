import { wingTransfer } from './wing_inhibition.mjs'
import {wingProjection} from './wing_afferents.mjs'
// One AN19B001 population for loom, contact, initiation and wing motion.
// The lower thoracic, TTM and hinge dynamics follow motor/initiation and
// motor/flight in the archived model. All coordinates here are per cell.
import { collateralCurrent } from './psi_inputs.mjs'
import init from '../motor/initiation.json' with { type: 'json' }
import jump from '../motor/jump-map.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { addFeedback, blockFlightCells } from './flight_feedback.mjs'
import { side, gain, mean, project, settle, positive } from '../motor/connect.mjs'
const { max, tanh } = Math
const { P: launch, relax, groups, cells } = projectors(init)
// jump-map and initiation enumerate the same four cells in different orders.
const destinations = jump.groups.upper.map((id) => groups.upper.indexOf(id))
if (destinations.includes(-1) || new Set(destinations).size !== groups.upper.length)
  throw Error('AN19B001 identity')
const aff = 'wingCS>upper'
const remapped = jump.edges[aff].map((x, j) => (j % 3 === 0 ? destinations[x] : x))
const feedback = projectors({ ...jump, edges: { [aff]: remapped } }).P[aff]
const upperSlot = groups.upper.map((i) => groups.raise.indexOf(i))
const caudal = groups.upper.map((i) => cells[i][4] === 10112)
const lowerIndex = groups.legIN.map((i) => cells[i][1])
export function liftPool(a, b, s, cut, ids) {
  const P = launch
  const f = b.wings
  this.afferents(b, s, cut)
  const { buf, drive, upper, lower, legIN, inhibit } = this
  // Feed-forward inhibition and inter-segmental recurrence.
  P['drive>inhibit'](drive, buf.inhibit.fill(0), 1 / 500)
  this.terminal?.add('inhibit', f.long, buf.inhibit, cut)
  P['inhibit>inhibit'](inhibit, buf.inhibit, 1 / 65)
  addFeedback(a.thirstCandidate.wingPower.feedback, 'inhibit', buf.inhibit, 1 / 500)
  relax(inhibit, buf.inhibit, 0.17, cut.AN05B006)
  blockFlightCells('inhibit', inhibit, cut, ids)
  P['drive>upper'](drive, buf.upper.fill(0), 1 / 230)
  P['inhibit>upper'](inhibit, buf.upper, 1 / 330)

  const q = a.thirstCandidate.wingPower
  if (!cut.tdtWing && !cut.airFeedback) feedback(q.wingCS, buf.upper, 1 / 230)
  if (!cut.tdtWing && !cut.airFeedback) wingProjection(q.wingTerminals,'upper',buf.upper,cut,1/230,null,null,destinations)
  // f.buf.raise is the unrectified GF/long projection. The four
  // overlapping entries of f.raise are filled only from this membrane.
  for (let i = 0; i < 4; i++) {
    const slot = upperSlot[i]
    const silent =
      cut.raise ||
      cut.AN19B001 ||
      cut.flight ||
      ids?.has(cells[groups.upper[i]][0]) ||
      (caudal[i] ? cut.caudal : cut.rostral)
    const base = buf.upper[i] + f.buf.raise[slot] + (cut.feedbackToUpper ? 0 : q.u.raise[slot])
    const x = q.takeoff.legacy ? base : collateralCurrent(q.collaterals, slot+2, base)
    const rate = positive(tanh((caudal[i] ? 1.35 : 1) * x - (caudal[i] ? this.caudalGain : 0.11)))
    upper[i] = silent ? 0 : upper[i] + (caudal[i] ? 0.31 : 0.56) * (rate - upper[i])
    f.raise[slot] = upper[i]
  }
  P['drive>lower'](drive, buf.lower.fill(0), 1 / 470)
  this.terminal?.add('lower', f.long, buf.lower, cut)
  P['inhibit>lower'](inhibit, buf.lower, 1 / 230)
  relax(lower, buf.lower, 0.3, cut.AN18B001, 0.22)
  const pre = buf.legIN.fill(0)
  P['drive>legIN'](drive, pre, 1 / 90)
  this.terminal?.add('legIN', f.long, pre, cut)
  P['legIN>legIN'](legIN, pre, 1 / 160)
  P['lower>legIN'](lower, pre, 1 / 43)
  P['inhibit>legIN'](inhibit, pre, 1 / 24)
  for (let i = 0; i < legIN.length; i++)
    legIN[i] += 0.44 * ((cut[lowerIndex[i]] ? 0 : max(0, tanh(pre[i] - 0.09))) - legIN[i])
  // Glutamate may be excitatory at this target (Cheong et al., Fig. 20).
  // Keep the inhibitory alternative as an intervention.
  const post = buf.jump.fill(0)
  P['legIN>jump'](legIN, post, (cut.inhibitoryTTM ? 1 : -1) / 122)
  P['drive>jump'](drive, post, 1 / 60)
  if (this.terminal?.shared) {
    this.terminal.integrate(post, cut)
    this.jump.set(f.jump)
  } else {
    relax(this.jump, post, 0.54, cut.TTMn || cut.flight || cut.legIN, 0.2)
    for (let i = 0; i < 2; i++) f.jump[i] = max(f.jump[i], this.legGain * this.jump[i])
  }

  // Readouts for launch probes. Neither mean is a motor input.
  this.wingSignal = mean(upper)
  this.legSignal = mean(this.jump)
  this.output = this.wingSignal
  b.environment.initiation = this.output
  f.raised = this.wingSignal
  f.ltct = this
}

export function musclePool(a, scale, cut) {
  const q = a.thirstCandidate.wingPower
  // The nervous system and ThoraxTransfer both request the same interval.
  if (q.integrations === q.efferentSteps) return
  if (q.integrations !== q.efferentSteps + 1) throw Error('Missing wing integration')
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  const P = project,
    upper = a.brain.environment.flight.upper
  const { buf, drive, boost, tect, restrict, swerve, wingCS, vertical } = this
  P['drive>restrict'](drive, buf.restrict.fill(0), 1 / 100)
  P['boost>restrict'](boost, buf.restrict, 1 / 155)
  wingTransfer(q,'wingCS>restrict',wingCS, buf.restrict, 1 / 225)
  P['swerve>restrict'](swerve, buf.restrict, 1 / 60)
  if (!cut.upperToTect) launch['upper>restrict'](upper, buf.restrict, 1 / 100)
  addFeedback(q.feedback, 'restrict', buf.restrict, 1 / 225)
  settle(restrict, buf.restrict, 0.36, cut.restrict ? 0 : 1, gain.restrict)
  blockFlightCells('restrict', restrict, cut, ids)
  P['drive>tect'](drive, buf.tect.fill(0), 1 / 95)
  P['saccade>tect'](this.saccade, buf.tect, 1 / 95)
  P['boost>tect'](boost, buf.tect, 1 / 65)
  wingTransfer(q,'wingCS>tect',wingCS, buf.tect, 1 / 260)
  P['swerve>tect'](swerve, buf.tect, 1 / 60)
  P['tect>tect'](tect, buf.tect, 1 / 320)
  P['restrict>tect'](restrict, buf.tect, 1 / 340)
  if (!cut.upperToTect) launch['upper>tect'](upper, buf.tect, 1 / 95)
  addFeedback(q.feedback, 'tect', buf.tect, 1 / 320)
  settle(tect, buf.tect, 0.47, cut.tect ? 0 : 1, gain.tect)
  blockFlightCells('tect', tect, cut, ids)
  P['vertical>dvmIN'](vertical, buf.dvmIN.fill(0), 1 / 180)
  settle(this.dvmIN, buf.dvmIN, 0.58)
  blockFlightCells('dvmIN', this.dvmIN, cut, ids)
  P['vertical>steerIN'](vertical, buf.steerIN.fill(0), 1 / 62)
  settle(this.steerIN, buf.steerIN, 0.51)
  P['raise>wingsIN'](this.raise, buf.wingsIN.fill(0), 1 / 205)
  addFeedback(q.feedback, 'wingsIN', buf.wingsIN, 1 / 205)
  settle(this.wingsIN, buf.wingsIN, 0.58)
  blockFlightCells('wingsIN', this.wingsIN, cut, ids)
  const power = buf.ifm.fill(0)
  P['wingsIN>ifm'](this.wingsIN, power, 1 / 1100)
  P['drive>ifm'](drive, power, cut.direct ? 0 : 1 / 245)
  P['boost>ifm'](boost, power, 1 / 280)
  P['tect>ifm'](tect, power, 1 / 650)
  P['restrict>ifm'](restrict, power, 1 / 620)
  P['dvmIN>ifm'](this.dvmIN, power, 1 / 200)
  P['swerve>ifm'](swerve, power, 1 / 260)
  for (let i = 0; i < power.length; i++) power[i] += q.u.ifm[i] / scale[i]
  const burst = this.onset.fill(0)
  P['gfc>ifm'](this.gfc, burst, 1 / 110)
  P['psi>ifm'](this.psi, burst, 1 / 41)
  // Preserve the sustained AN19B001 input as well as its fast change.
  // One chemical edge feeds both components of the intrinsic current.
  const input = q.raiseAtPower.fill(0)
  if (!cut.raiseToPower) P['raise>ifm'](this.raise, input, 1 / 170)
  for (let j = 0; j < input.length; j++) {
    power[j] += input[j]
    burst[j] += input[j]
  }
  P['long>ifm'](this.long, burst, 1 / 50)
  for (let i = 0; i < 24; i++) {
    const block = q.disabled[i]
    this.ifm[i] = block ? 0 : this.ifm[i] + 0.48 * (positive(power[i]) * gain.ifm[i] - this.ifm[i])
    const x = block ? 0 : tanh(burst[i] * 1.4)
    burst[i] = positive(x - this.priming[i] * 1.45)
    this.priming[i] += 0.46 * (x - this.priming[i])
  }
  this.power.step(this.ifm, burst, cut)
  q.efferentSteps++
  // Chemical synapses onto w-cHINs and b1/b2. Coupling of w-cHIN
  // to contralateral b1 via gap junctions is an additional approximation.
  P['bank>chin'](this.bank, buf.chin.fill(0), 1 / 150)
  P['saccade>chin'](this.saccade, buf.chin, 1 / 210)
  P['swerve>chin'](swerve, buf.chin, 1 / 32)
  P['haltere>chin'](this.haltere, buf.chin, 1 / 650)
  wingTransfer(q,'wingCS>chin',wingCS, buf.chin, 1 / 820)
  wingProjection(q.wingTerminals,'chin',buf.chin,cut,1/820)
  settle(this.chin, buf.chin, 0.8, cut.chin ? 0 : 1)
  const steering = buf.steerMN.fill(0)
  P['chin>steerMN'](this.chin, steering, 1 / 88)
  if (!cut.chinGap) for (let i = 0; i < this.chin.length; i++) steering[1 - side.chin[i]] += 0.14 * this.chin[i]
  P['raise>steerMN'](this.raise, steering, 1 / 850)
  P['wingsIN>steerMN'](this.wingsIN, steering, 1 / 950)
  P['glide>steerMN'](this.glide, steering, 1 / 93)
  P['vertical>steerMN'](vertical, steering, 1 / 310)
  P['steerIN>steerMN'](this.steerIN, steering, 1 / 1300)
  P['land>steerMN'](this.land, steering, 1 / 150)
  P['swerve>steerMN'](swerve, steering, 1 / 65)
  P['saccade>steerMN'](this.saccade, steering, 1 / 560)
  P['bank>steerMN'](this.bank, steering, 1 / 125)
  P['haltere>steerMN'](this.haltere, steering, 1 / 940)
  wingTransfer(q,'wingCS>steerMN',wingCS, steering, 1 / 2500)
  P['drive>steerMN'](drive, steering, 1 / 960)
  P['boost>steerMN'](boost, steering, 1 / 875)
  settle(this.steerMN, steering, 0.71, cut.steeringMN ? 0 : 1)
  a.brain.environment.flight.steerMN.set(this.steerMN)
}
