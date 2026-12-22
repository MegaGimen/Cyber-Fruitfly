import { DLM, weakGap } from './dlm.mjs'
import { MotionVision, localLoom } from './retina.mjs'
// Rate populations sampled every 10 ms; asynchronous IFM neurons integrate
// every millisecond. Chemical projections are signed counts from the same male.
// Time constants, effective conductances and state-dependent gating are hypotheses.
import { vec, vector, project as P, clip, types, side, gain, mean, settle, positive } from './connect.mjs'
const { tanh, exp, min, max, abs } = Math
const ifmType = types.ifm
const dlm = Uint8Array.from(ifmType, (t) => +t.startsWith('DLMn'))
const dng = Uint8Array.from(types.drive, (t) => +t.startsWith('DNg02_'))
const half = side.ifm
export const family = Uint8Array.from(half, (sd, i) => sd * 2 + (dlm[i] ? 0 : 1))
const relu = (x) => max(0, tanh(x))
const sat = (x, threshold, width) => 0.5 + 0.5 * tanh((x - threshold) / width)
const pulse = Array.from({ length: 10 }, (_, i) => 'spike' + i)
export const strokeNames = types.steerMN.map((t, i) => t.split(' ')[0] + (side.steerMN[i] ? 'R' : 'L'))
// Estimated signs and mechanical leverage, shared by the tonic and
// perturbation calculations. These coefficients are not contact counts.
export function hingeSynergy(rest, b1, b2, b3, i1, i2, ps, tp) {
  return rest + 0.106 * b1 + 0.084 * b2 + 0.044 * tp + 0.03 * ps - 0.147 * b3 - 0.246 * i1 - 0.327 * i2
}
const groups = [
  'saccade',
  'glide',
  'flowIN',
  'axo',
  'gfDrive',
  'chin',
  'suppress',
  'wingsIN',
  'bridge',
  'flow',
  'vertical',
  'gf',
  'long',
  'swerve',
  'bank',
  'land',
  'moon',
  'contactIN',
  'drive',
  'boost',
  'raise',
  'psi',
  'gfc',
  'jump',
  'tect',
  'restrict',
  'dvmIN',
  'steerIN',
  'steerMN',
  'ifm',
]
// Direct electrical coupling strengths are absent from chemical connectomes.
// Use the paired GF and follower locations to preserve laterality.
const dlmIndex = Array.from({ length: 24 }, (_, i) => i)
  .filter((i) => dlm[i])
  .sort((a, b) => half[a] - half[b])
const dvmIndex = Array.from({ length: 24 }, (_, i) => i).filter((i) => !dlm[i])
// Same electrical conversion at each power cell in the conductance assay.
// Only the anatomical drive, onset and intrinsic voltage state differ.
export function muscleCurrent(v, onset, baseline, j) {
  const a = tanh(0.93 * v)
  const phasic = positive(a - baseline[j])
  baseline[j] += 0.41 * (a - baseline[j])
  return 0.108 * (1 - exp(-v * 16)) + 0.00145 * a * a + 0.046 * phasic + 0.29 * onset
}
class PowerCells {
  constructor() {
    this.vm = vec(24)
    this.ahp = vec(24)
    this.rate = vec(24)
    this.current = vec(24)
    this.spikes = vec(10)
    this.dlm = new DLM()
    this.baseline = vec(10)
  }
  step(drive, onset, cut) {
    const { vm, ahp, rate, current, spikes, dlm, baseline } = this
    // Convert signed synaptic drive to effective input current. This transfer
    // and the initial transient are inferred, not the measured conductances.
    const gap = cut.gap ? 0 : cut.strongGap ? 0.003 : weakGap
    for (let j = 0; j < 10; j++) {
      const i = dlmIndex[j]
      dlm.current[j] = muscleCurrent(drive[i], onset[i], baseline, j)
    }
    // The intracellular parameters in the paper are for DLMns. DVMns retain
    // a separate integrate-to-threshold approximation and a refractory current.
    if (this.elevator) this.elevator.excite(drive, onset, cut)
    else
      for (let j = 0; j < 14; j++) {
        const i = dvmIndex[j]
        current[i] = 0.016 * tanh(drive[i] * 0.92) + onset[i] * 0.13
      }
    for (let t = 0; t < 10; t++) {
      let fired = 0
      const events = dlm.ms(gap)
      for (let j = 0; j < 10; j++) if ((events >> j) & 1) fired |= 1 << dlmIndex[j]
      if (this.elevator) fired |= this.elevator.ms()
      else
        for (let j = 0; j < 14; j++) {
          const i = dvmIndex[j]
          vm[i] = max(0, 0.997 * vm[i] + current[i] - 0.012 * ahp[i])
          ahp[i] *= 0.915
          if (vm[i] >= 1) {
            vm[i] -= 1
            ahp[i] = 1
            fired |= 1 << i
          }
        }
      for (let i = 0; i < 24; i++) rate[i] = 0.99446 * rate[i] + 0.463 * ((fired >> i) & 1)
      spikes[t] = fired
    }
  }
}
export class Flight {
  constructor() {
    this.vision = new MotionVision()
    this.buf = {}
    for (const group of groups) {
      this[group] = vector(group)
      this.buf[group] = vector(group)
    }
    this.loom = vec(8)
    this.expanding = vector('loom')
    this.contact = vec(12)
    this.haltere = vec(2)
    this.wingCS = vec(2)
    this.sweepReduction = vec(2)
    this.sweepMN = vector('steerMN')
    this.sweepGain = 1
    this.lh = vector('lh')
    this.previous = vec(6).fill(1)
    this.motionChange = vec(4)
    this.onset = vec(24)
    this.priming = vec(24)
    this.power = new PowerCells()
    this.ground = 1
    this.unload = 0
    this.tactile = 0
    this.startle = 0
    this.motorState = 0
    this.tonic = 0
    this.reach = 0
    this.pressure = 0
    this.arrest = this.unloaded = this.ventral = 0
  }
  // Response about a matched-sweep operating point. The afferent rate
  // change is a hypothesis, gated by the last measured hinge velocities.
  // The signed sum through wingCS > steerMN uses all recorded contacts.
  sweepResponse(s, cut) {
    const r = this.sweepReduction
    const deficit =
      cut.sweep || cut.wingCS || cut.steeringMN || !s.sweepSpeed
        ? 0
        : positive(1 / Math.sqrt(s.sweepLoad) - 1) * clip(5 * s.stroke)
    for (let j = 0; j < 2; j++) r[j] = deficit ? deficit * clip(s.sweepSpeed[j] / 420) : 0
    const v = P['wingCS>steerMN'](r, this.sweepMN.fill(0), -1)
    let release = 0
    for (let i = 0; i < 2; i++)
      release += hingeSynergy(0, v[i], v[2 + i], v[4 + i], v[6 + i], v[8 + i], v[10 + i], v[12 + i])
    this.sweepGain = 1 + 0.22 * tanh(release / 132)
    return this.sweepGain
  }
  afferents(s, legs, cut) {
    const { contact, previous, buf, loom, flow } = this
    this.transient ??= 0
    if (s.native) {
      this.sweepResponse(s, cut)
      this.escapeRaise ??= vector('raise')
      this.raise.set(this.escapeRaise)
    }
    const foot = clip(s.foot)
    const stroke = s.stroke || 0
    this.unload += 0.16 * (1 - foot - this.unload)
    this.ground = foot
    let total = 0
    for (let i = 0; i < 6; i++) {
      const load = s.pads ? s.pads[i] : foot * legs.load[i]
      // Onset on a newly loaded tarsus, followed by sensory adaptation.
      const rise = positive(load - previous[i])
      previous[i] += 0.24 * (load - previous[i])
      contact[i] = cut.bristle ? 0 : clip(2.5 * rise)
      contact[6 + i] = cut.legTouch ? 0 : load
      total += contact[i]
    }
    this.tactile = total / 6
    P['contact>contactIN'](contact, buf.contactIN.fill(0), 1 / 170)
    settle(this.contactIN, buf.contactIN, 0.64)
    P['contact>moon'](contact, buf.moon.fill(0), 1 / 390)
    P['contactIN>moon'](this.contactIN, buf.moon, 1 / 500)
    settle(this.moon, buf.moon, 0.6)
    if (cut.moon) this.moon.fill(0)
    if (s.native) {
      // The ascending cells integrate contacts from multiple legs. Their
      // influence on thorax damping and the persistence below are inferred.
      const input = mean(this.moon) * (this.tactile + 0.75 * foot)
      const recruitment = clip(5 * input * this.unloaded)
      this.arrest += (recruitment > this.arrest ? 0.53 : 0.025) * (recruitment - this.arrest)
      const free = stroke * exp(-11 * foot)
      this.unloaded += (free > this.unloaded ? 0.22 : 0.09) * (free - this.unloaded)
    }
    for (let i = 0; i < 2; i++) {
      const e = cut.blind ? 0 : ((i ? s.expandR : s.expandL) ?? s.expansion)
      loom[i] = tanh(2.7 * e)
      loom[i + 2] = tanh(4 * e * e + e)
      loom[i + 4] = tanh(2 * e)
      loom[i + 6] = tanh(2.3 * e)
      const rotation = (s.rotation || 0) * (i ? 1 : -1)
      this.haltere[i] = cut.haltere ? 0 : stroke * (0.5 + 0.5 * tanh(0.16 * rotation))
      this.wingCS[i] = cut.wingCS ? 0 : clip(i ? s.wingR || 0 : s.wingL || 0)
    }
    // Downward panoramic retinal flow excites LPT27 and LPT49. Tonic
    // activity also allows disinhibition of lift during upward retinal flow.
    this.vision.update(s.panorama, flow, cut)
    // An expanding edge below the equator favours clearance over
    // extension toward the surface (Straw et al., 2010). Assignment to
    // the landing and vertical gain paths is a testable model choice.
    this.ventral += 0.39 * ((s.ventral || 0) * stroke - this.ventral)
    const underneath = cut.blind || cut.ventral ? 1 : exp(-2.4 * this.ventral)
    localLoom(s.loomAngle ?? 0, loom, this.expanding)
    // A measured-column preparation can replace specific populations
    // before the existing contact matrices. Never sum two copies.
    this.retinalInput?.(this.expanding, cut)
    if (cut.LC4)
      for (let j = 0; j < this.expanding.length; j++) if (types.loom[j] === 'LC4') this.expanding[j] = 0
    // Alternative descending branches are selected by anatomical reach,
    // not experimentally identified as mediators of altitude control.
    for (let i = 0; i < 4; i++) this.motionChange[i] = positive(flow[i] - 0.32)
    P['flow>glide'](this.motionChange, buf.glide.fill(0), 1 / 105)
    P['flow>flowIN'](this.motionChange, buf.flowIN.fill(0), 1 / 194)
    settle(this.glide, buf.glide, 0.56, cut.parallel ? 0 : 1)
    settle(this.flowIN, buf.flowIN, 0.35, cut.parallel ? 0 : 1, gain.flowIN)
    P['loom>gf'](this.expanding, buf.gf.fill(0), 1 / 5200)
    this.retinalRelay?.(this.expanding, buf.gf, cut)
    P['loom>gfDrive'](this.expanding, buf.gfDrive.fill(0), 1 / 130)
    settle(this.gfDrive, buf.gfDrive, 0.61, cut.escape ? 0 : 1)
    P['gfDrive>gf'](this.gfDrive, buf.gf, 1 / 5400)
    // AN08B098 increases excitability of GF axons. The gain below is
    // an inference; v1 chemical counts do not measure axonal conductance.
    P['gfDrive>axo'](this.gfDrive, buf.axo.fill(0), 1 / 145)
    P['long>axo'](this.long, buf.axo, 1 / 85)
    P['gf>axo'](this.gf, buf.axo, 1 / 55)
    settle(this.axo, buf.axo, 0.55, cut.axo ? 0 : 1)
    if (s.native) {
      // In the air the swerve and landing branches can still respond to
      // expansion. Recent startle activity and unloading reduce re-triggering.
      this.transient += 0.021 * (max(this.startle, stroke) - this.transient)
    }
    // Decouple the takeoff response when beating wings and unloaded feet
    // jointly indicate flight. Surface expansion still reaches the swerve
    // and landing populations. This gain is an explicit hypothesis.
    const flyingInput = cut.flightState ? 0 : this.unloaded
    const escapeGain = s.native ? exp(-4.2 * this.transient - 1.7 * stroke - 2.4 * flyingInput) : 1
    const facilitation = P['axo>gf'](this.axo, this.gf.fill(0), 1 / 330)
    P['loom>long'](this.expanding, buf.long.fill(0), 1 / 3700)
    P['loom>swerve'](this.expanding, buf.swerve.fill(0), 1 / 4400)
    for (let i = 0; i < 2; i++) {
      // Short and long paths are parallel. Strong rapid expansion favours GF.
      const z = buf.gf[i] * (1 + facilitation[i]) * escapeGain
      this.gf[i] = cut.escape || cut.gf ? 0 : relu((z - 0.27) * 3.8)
      this.swerve[i] = cut.escape || cut.DNp03 ? 0 : relu(buf.swerve[i] * 2.3) * stroke
    }
    settle(this.long, buf.long, 0.43, cut.escape || cut.long ? 0 : 2.5 * escapeGain, gain.long)
    if (cut.DNp02 || cut.DNp11) {
      for (let i = 0; i < this.long.length; i++) if (cut[types.long[i]]) this.long[i] = 0
    }
    P['loom>land'](this.expanding, buf.land.fill(0), (stroke * underneath) / 850)
    if (s.lower && !cut.blind && !cut.padImage) {
      // A second local loom is seen in the substrate. Graded in-flight
      // gain is inferred from tarsal unloading and the wing afferents.
      const q = s.lower * this.unloaded ** 2
      const lower = (this.lowerLoom ??= vector('loom'))
      lower.fill(tanh(2.7 * q))
      P['loom>land'](lower, buf.land, stroke / 850)
    }
    P['moon>land'](this.moon, buf.land, 1 / 215)
    P['swerve>suppress'](this.swerve, buf.suppress.fill(0), 1 / 85)
    settle(this.suppress, buf.suppress, 0.61)
    P['suppress>land'](this.suppress, buf.land, 1 / 18)
    P['swerve>land'](this.swerve, buf.land, 1 / 18)
    settle(this.land, buf.land, 0.48, cut.landing ? 0 : 1, gain.land)
    this.reach = mean(this.land)
    P['flow>vertical'](flow, buf.vertical.fill(0), 1 / 238)
    P['loom>vertical'](this.expanding, buf.vertical, stroke / 900)
    P['land>vertical'](this.land, buf.vertical, 1 / 240)
    if (s.windSense) for (let i = 0; i < 2; i++) buf.vertical[i] += s.windSense.vertical[i]
    const ascentCue = s.lower && !cut.padImage ? exp(-1.25 * s.lower) : 1
    // A contracting overhead gap produces downward peripheral flow,
    // expanding lower-field texture has the opposite effect.
    if ((s.upper || s.canopy) && !cut.blind && !cut.ceilingFlow)
      for (let i = 0; i < 2; i++) buf.vertical[i] += (s.upper ?? 0) * 1.2 + (s.canopy ?? 0) * 1.3
    settle(this.vertical, buf.vertical, 0.65, cut.DNa10 ? 0 : underneath * ascentCue, gain.vertical)
    // Mixed electrical / chemical contacts are known on these two paths.
    P['gf>psi'](this.gf, buf.psi.fill(0), 1 / 16)
    P['gf>gfc'](this.gf, buf.gfc.fill(0), 1 / 27)
    P['long>gfc'](this.long, buf.gfc, 1 / 90)
    settle(this.gfc, buf.gfc, 0.86)
    for (let i = 0; i < 2; i++)
      this.psi[i] = cut.PSI ? 0 : relu(buf.psi[i] + (cut.fastGap ? 0 : 1.6 * this.gf[1 - side.psi[i]]))
    P['gf>raise'](this.gf, buf.raise.fill(0), 1 / 65)
    P['long>raise'](this.long, buf.raise, 1 / 320)
    settle(this.raise, buf.raise, 0.62, cut.raise ? 0 : 1, gain.raise)
    P['gf>jump'](this.gf, buf.jump.fill(0), 1 / 105)
    P['long>jump'](this.long, buf.jump, 1 / 48)
    P['gfc>jump'](this.gfc, buf.jump, 1 / 86)
    if (this.terminal?.shared) for (let i = 0; i < 2; i++) buf.jump[i] += this.terminal.current[i]
    for (let i = 0; i < 2; i++) {
      const depolarization = buf.jump[i] + (cut.fastGap ? 0 : 1.8 * this.gf[i])
      this.jump[i] = cut.TTMn || cut.flight ? 0 : relu(13 * (depolarization - 0.34))
    }
    if (s.native) this.escapeRaise.set(this.raise)
    this.startle = max(mean(this.gf), 0.87 * mean(this.raise), 0.8 * mean(this.jump))
  }
  recruit(b, s, cut) {
    const { buf, drive, bridge } = this
    P['lc>bridge'](b.lc, buf.bridge.fill(0), 1 / 55)
    P['aotu>bridge'](b.v, buf.bridge, 1 / 8)
    P['lh>bridge'](this.lh, buf.bridge, 1 / 26)
    settle(bridge, buf.bridge, 0.38, cut.bridge ? 0 : 1, gain.bridge)
    P['bridge>drive'](bridge, buf.drive.fill(0), 1 / 42)
    P['bridge>boost'](bridge, buf.boost.fill(0), 1 / 420)
    P['flowIN>drive'](this.flowIN, buf.drive, 1 / 128)
    P['flowIN>boost'](this.flowIN, buf.boost, 1 / 620)
    // There is no established universal voluntary launch neuron. These
    // are explicit candidate drives, separately removable in experiments.
    const contact = this.tactile * mean(this.moon) * this.unload
    this.pressure += 0.52 * (contact - this.pressure)
    const visual = mean(bridge.subarray(0, 14))
    const odor = 0.5 * (bridge[14] + bridge[15])
    const context = b.environment
    const initiative = context?.flight?.update(b, s, cut) ?? 0
    const appetite = context ? (0.13 + 1.35 * context.moving) * exp(-4.0 * context.social - 1.75 * s.near) : 1
    const far = sat(0.16 - b.retina, 0, 0.05) * appetite
    // In the integrated model, pad load has a stronger effect on
    // cessation of flapping than an expanding image alone.
    const landed = s.sweepFeedback && !cut.earlyStop ? exp(-2.5 * this.unloaded) : 1
    const arrest =
      (context?.landing || 0) * 0.65 * landed +
      2.5 * this.arrest +
      b.brake +
      b.contact +
      0.68 * b.landing * landed +
      1.8 * this.pressure +
      0.55 * this.reach * landed
    const recruit = cut.voluntary
      ? 0
      : b.goal * far * (0.64 + 1.7 * visual) + b.food * exp(-3.9 * b.pn) * (0.42 + 0.78 * odor)
    // DNg02 modulates stroke, it is not sufficient to trigger the launch alone.
    const escape = 1.6 * this.startle + 0.93 * b.alarm
    const commitment = initiative + (context?.flight?.persistence || 0) * 0.68
    // Candidate proprioceptive loop. Persistent hinge strain and
    // unloading support the flight drive. Remove it independently of
    // slow OAMB modulation. Exact recipients/gain are unknown.
    let proprio = 0
    if (s.sweepFeedback && !cut.airFeedback) {
      const down = positive(0.32 - mean(this.flow))
      const lift = s.sweepFeedback + (cut.flowLift ? 0 : 1.2 * down + 0.68 * (s.lower ?? 0))
      proprio = lift * mean(this.wingCS) * this.unloaded
    }
    const command = positive(recruit + escape + commitment + 0.26 * this.motorState + proprio - 1.15 * arrest)
    this.tonic += 0.41 * (sat(command, 0.43, 0.115) - this.tonic)
    this.motorState += 0.22 * (clip((s.stroke || 0) + mean(this.raise)) - this.motorState)
    // Tarsal load and courtship drive depress bilateral power recruitment.
    // The unilateral song pathway has its own traced thoracic projections.
    const inhibition = context ? exp(-9 * this.arrest) / (1 + 3.5 * b.pressure + 1.75 * b.songMotor) : 1
    const gainMotor = clip(1 - 2.1 * this.pressure) * inhibition
    for (let i = 0; i < drive.length; i++) {
      const dir = side.drive[i] ? -1 : 1
      const bias = dir * (b.turnL - b.turnR)
      const current = dng[i]
        ? this.tonic * (0.82 + 0.32 * bias) + 0.52 * buf.drive[i] + 0.22 * escape
        : 0.4 * this.tonic + (context ? 0.05 : 0.43) * b.songMotor + 0.15 * this.startle
      const disabled = cut.flight || cut.dn === i || (dng[i] ? cut.DNg02 : cut.DNa08)
      drive[i] += 0.35 * ((disabled ? 0 : relu(current * gain.drive[i]) * gainMotor) - drive[i])
    }
    for (let i = 0; i < 2; i++) {
      const boost = 0.96 * this.tonic + 0.34 * buf.boost[i] + escape * 0.18
      this.boost[i] += 0.55 * ((cut.flight || cut.DNp31 ? 0 : relu(boost) * gainMotor) - this.boost[i])
    }
    P['aotu>saccade'](b.v, buf.saccade.fill(0), 1 / 38)
    P['swerve>saccade'](this.swerve, buf.saccade, 1 / 195)
    for (let i = 0; i < 2; i++) buf.saccade[i] += 0.24 * b.goal
    settle(this.saccade, buf.saccade, 0.63, cut.DNa15 ? 0 : 1)
    P['aotu>bank'](b.v, buf.bank.fill(0), 1 / 4.2)
    P['glide>bank'](this.glide, buf.bank, 1 / 320)
    P['swerve>bank'](this.swerve, buf.bank, 1 / 110)
    for (let i = 0; i < 2; i++) {
      if (s.windSense) buf.bank[i] += s.stroke * s.windSense.bank[i]
      const ipsi = i ? b.turnR : b.turnL
      this.bank[i] += 0.58 * ((cut.DNa04 ? 0 : relu(1.8 * ipsi + buf.bank[i])) - this.bank[i])
    }
  }
  thoracic(cut) {
    const { buf, drive, boost, tect, restrict, swerve, wingCS, vertical } = this
    P['drive>restrict'](drive, buf.restrict.fill(0), 1 / 100)
    P['boost>restrict'](boost, buf.restrict, 1 / 155)
    P['wingCS>restrict'](wingCS, buf.restrict, 1 / 225)
    P['swerve>restrict'](swerve, buf.restrict, 1 / 60)
    settle(restrict, buf.restrict, 0.36, cut.restrict ? 0 : 1, gain.restrict)
    P['drive>tect'](drive, buf.tect.fill(0), 1 / 95)
    P['saccade>tect'](this.saccade, buf.tect, 1 / 95)
    P['boost>tect'](boost, buf.tect, 1 / 65)
    P['wingCS>tect'](wingCS, buf.tect, 1 / 260)
    P['swerve>tect'](swerve, buf.tect, 1 / 60)
    P['tect>tect'](tect, buf.tect, 1 / 320)
    P['restrict>tect'](restrict, buf.tect, 1 / 340)
    settle(tect, buf.tect, 0.47, cut.tect ? 0 : 1, gain.tect)
    P['vertical>dvmIN'](vertical, buf.dvmIN.fill(0), 1 / 180)
    settle(this.dvmIN, buf.dvmIN, 0.58)
    P['vertical>steerIN'](vertical, buf.steerIN.fill(0), 1 / 62)
    settle(this.steerIN, buf.steerIN, 0.51)
    P['raise>wingsIN'](this.raise, buf.wingsIN.fill(0), 1 / 205)
    settle(this.wingsIN, buf.wingsIN, 0.58)
    const power = buf.ifm.fill(0)
    P['wingsIN>ifm'](this.wingsIN, power, 1 / 1100)
    P['drive>ifm'](drive, power, cut.direct ? 0 : 1 / 245)
    P['boost>ifm'](boost, power, 1 / 280)
    P['tect>ifm'](tect, power, 1 / 650)
    P['restrict>ifm'](restrict, power, 1 / 620)
    P['dvmIN>ifm'](this.dvmIN, power, 1 / 200)
    P['swerve>ifm'](swerve, power, 1 / 260)
    const burst = this.onset.fill(0)
    P['gfc>ifm'](this.gfc, burst, 1 / 110)
    P['psi>ifm'](this.psi, burst, 1 / 41)
    P['raise>ifm'](this.raise, burst, 1 / 170)
    P['long>ifm'](this.long, burst, 1 / 50)
    for (let i = 0; i < 24; i++) {
      const block = cut.flight || cut.ifm || (dlm[i] ? cut.DLMn : cut.DVMn)
      this.ifm[i] += 0.48 * ((block ? 0 : positive(power[i]) * gain.ifm[i]) - this.ifm[i])
      const x = block ? 0 : tanh(burst[i] * 1.4)
      burst[i] = positive(x - this.priming[i] * 1.45)
      this.priming[i] += 0.46 * (x - this.priming[i])
    }
    this.power.step(this.ifm, burst, cut)
    // Chemical synapses onto w-cHINs and b1/b2. Coupling of w-cHIN
    // to contralateral b1 via gap junctions is an additional approximation.
    P['bank>chin'](this.bank, buf.chin.fill(0), 1 / 150)
    P['saccade>chin'](this.saccade, buf.chin, 1 / 210)
    P['swerve>chin'](swerve, buf.chin, 1 / 32)
    P['haltere>chin'](this.haltere, buf.chin, 1 / 650)
    P['wingCS>chin'](wingCS, buf.chin, 1 / 820)
    settle(this.chin, buf.chin, 0.8, cut.chin ? 0 : 1)
    const steering = buf.steerMN.fill(0)
    P['chin>steerMN'](this.chin, steering, 1 / 88)
    if (!cut.chinGap)
      for (let i = 0; i < this.chin.length; i++) steering[1 - side.chin[i]] += 0.14 * this.chin[i]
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
    P['wingCS>steerMN'](wingCS, steering, 1 / 2500)
    P['drive>steerMN'](drive, steering, 1 / 960)
    P['boost>steerMN'](boost, steering, 1 / 875)
    settle(this.steerMN, steering, 0.71, cut.steeringMN ? 0 : 1)
  }
  write(u) {
    for (let i = 0; i < pulse.length; i++) u[pulse[i]] = this.power.spikes[i]
    for (let i = 0; i < strokeNames.length; i++) u[strokeNames[i]] = this.steerMN[i]
    if (this.arrest) u.wingBrake = this.arrest
    u.ttmL = this.jump[1]
    u.ttmR = this.jump[0]
  }
}
