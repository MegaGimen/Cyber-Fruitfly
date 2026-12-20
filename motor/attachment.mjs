// Effective claw/pulvillus recruitment. Local load and joint excursions
// are the only afferents. Contact itself and the associated normal force
// are computed by the solver. No incidence angle or wall identity.
import { projection, subclass, types, leg, vector, clip, mean } from './connect.mjs'
const { abs, max, min, cos, sin, tanh, hypot } = Math
const cs = projection('legCS>legMN')
const input = projection('legCS>pre'),
  motor = projection('pre>legMN')
const sources = leg.legCS,
  targets = leg.legMN
const levers = types.legMN.map((t) =>
  t.startsWith('ltm')
    ? 1
    : t === 'Ti flexor MN'
      ? 0.5
      : t === 'Ta depressor MN'
        ? 0.9
        : t === 'Ta levator MN'
          ? -0.9
          : 0,
)
const classes = subclass.legCS.map((k) => (k === 'campaniform sensilla' ? 0 : k === 'hair plate' ? 2 : 1))
const vec = () => new Float64Array(6)
export class Attachment {
  constructor(args = {}) {
    this.sensors = vector('legCS')
    this.pre = vector('pre')
    this.output = vector('legMN')
    this.force = vec()
    this.bend = vec()
    this.strain = vec()
    this.tension = vec()
    this.hold = vec()
    this.grip = vec()
    this.gain = args.gain ?? 2
    this.duty = args.duty ?? 0.65
    this.baseline = args.baseline ?? 0.6
    this.support = args.support ?? 1
    this.stiffness = args.stiffness ?? 1
    this.phase = args.phase ?? 0
    this.latch = args.latch ?? 0
    this.stand = args.stand ?? 0
    this.footwide = args.footwide ?? 0
    this.retain = args.retain ?? 0
    this.tendon = args.tendon ?? 0
    this.flexGuard = args.flexGuard ?? 0
    this.claw = vec()
    this.supported = vec()
    this.protect = vec()
    this.hip = vec()
    this.knee = args.knee ?? 0
    this.loadShare = args.loadShare ?? 0
    this.forward = args.forward ?? 0
    this.flex = args.flex ?? 0
    this.tone = args.tone ?? 0
    this.pair = args.pair ?? 0
    this.debt = vec()
    this.drive = 0
    this.anchor = args.anchor ?? 0
    this.sweep = args.sweep ?? 0
    this.span = args.span ?? 0
    this.body = args.body ?? 0
    this.exclusive = args.exclusive ?? false
  }
  // The tip can only transmit adhesive force when the two contact
  // surfaces meet. A passive tensile contribution appears immediately,
  // muscle feedback integrates slowly from local load at each foot.
  sole(ctrl, rig, release, cut) {
    if (!this.retain || cut.smooth) return
    const { d, rig: G } = rig
    const sen = d.sensordata
    for (let i = 0; i < 6; i++) {
      const n = sen[G.feet[i]]
      const bearing = clip(6 * n)
      this.claw[i] = max(bearing, this.claw[i] * 0.68)
      this.supported[i] += 0.35 * (bearing - this.supported[i])
    }
    for (let i = 0; i < 6; i++) {
      const pre = G.adh[i],
        t = 7 * i
      const gate = i < 2 ? 1 : i < 4 ? 0.64 : 0.21
      // Release the attachment as the opposing limb accepts load.
      const coupled = cut.proprioception || cut.camp ? 0 : this.retain * clip(1 - 1.1 * this.supported[i ^ 1])
      const strain = gate * this.claw[i] * coupled
      this.protect[i] += 0.26 * (strain - this.protect[i])
      ctrl[pre] += clip(this.protect[i] * 1.5) * (1 - release) * (1 - ctrl[pre])
      // Joint excursions oppose excessive leg extension under tensile
      // load. After unloading, tarsal reach recovers.
      const lift = this.claw[i] * this.protect[i] * this.tendon
      const extend = (1 - this.supported[i]) * this.flexGuard * gate * coupled
      this.hip[i] += 0.15 * ((extend - lift) * (1 - release) - this.hip[i])
      const tone = this.hip[i]
      ctrl[G.legs[t + 3]] += tone * 0.53
      ctrl[G.legs[t + 5]] -= tone * 0.32
      ctrl[G.legs[t]] -= tone * 0.43
    }
  }
  update(legs, rig, contact, cut, pads, targetsOut) {
    const { d, m, rig: G } = rig
    const { force, bend, strain, sensors, pre, output, tension } = this
    for (let i = 0; i < 6; i++) {
      const load = d.sensordata[G.feet[i]]
      force[i] += 0.49 * ((cut.camp ? 0 : tanh(load / 0.45)) - force[i])
      const k = m.qaddr[7 * i + 5],
        hip = m.qaddr[7 * i + 1]
      bend[i] = clip(abs(d.qpos[k]) / 1.25 + abs(d.qvel[k - 1]) / 230)
      strain[i] = clip(abs(d.qpos[hip]) / 1.6)
      this.hold[i] = max(this.hold[i] * 0.42, contact[i])
    }
    for (let i = 0; i < sensors.length; i++) {
      const j = sources[i]
      sensors[i] = cut.proprioception
        ? 0
        : classes[i] === 0
          ? force[j]
          : classes[i] === 1
            ? bend[j]
            : strain[j]
    }
    input(sensors, pre.fill(0), 1 / 45)
    for (let i = 0; i < pre.length; i++) pre[i] = max(0, tanh(pre[i]))
    cs(sensors, output.fill(0), 1 / 15)
    if (!cut.padRelay) motor(pre, output, 1 / 420)
    tension.fill(0)
    for (let i = 0; i < output.length; i++) tension[targets[i]] += levers[i] * max(0, tanh(output[i]))
    this.drive = 0
    for (let i = 0; i < 6; i++) {
      const q = legs.phase[i] + this.phase
      const recruitment = clip(tanh(0.45 * tension[i]))
      this.drive += recruitment / 6
      const impulse = clip((cos(q) - cos(Math.PI * this.duty)) * 3 + 0.5)
      let neighbor = 0
      for (let j = 0; j < 6; j++) if (j !== i) neighbor += this.hold[j]
      const backing = clip(1 - (neighbor - 1.55) / 1.03) * this.support
      const field = cut.proprioception ? 0 : clip(0.68 * recruitment + 0.32 * force[i])
      const hold = clip(this.baseline + 0.4 * field)
      // Support from the opposite leg relieves ipsilateral tension.
      const extra = (i < 2 ? this.pair : 0.4 * this.pair) * this.hold[i] * (1 - this.hold[i ^ 1])
      const gate = max(impulse, backing * this.hold[i], extra)
      // Contact-dependent preload and passive release during a peeling
      // stroke. The force itself vanishes immediately if the foot lifts.
      const reserve = this.latch * clip(3.05 - neighbor)
      const grip = clip(max(hold * gate, reserve, this.stand))
      this.grip[i] = grip
      // Relative swing releases contact progressively. The adhesive gain
      // ceiling is in units of whole-animal weight, held fixed in controls.
      const gain = this.gain * 0.966
      m.gain[G.adh[i] * 10] = cut.smooth ? 0 : gain
      pads[i] = this.exclusive ? grip : max(pads[i], grip)
      for (let j = 0; j < 7; j++) {
        const k = G.legs[7 * i + j] * 10
        const g = (j < 5 ? 0.8 : 0.4) * this.stiffness
        m.gain[k] = g
        m.bias[k + 1] = -g
      }
      const offset = 7 * i
      const effort = legs.recruit[i] * (1 - 2 * legs.rev[i])
      const travel = this.sweep * legs.stride[i] * effort * sin(q)
      // Opposing coxa and femur moment arms. Approximate excursions
      // use a linearization about the walking posture, radians.
      const loaded = contact[i]
      const approach = clip(1 - loaded)
      const local = cut.proprioception ? 0 : 1
      this.debt[i] += 0.25 * ((approach - 0.28) * local - this.debt[i])
      // Prolong an unsupported reach, yield to vertical loading, and
      // flex the supporting limb during the rearward stance stroke.
      const raise = this.flex * this.debt[i] + this.tone * (i < 2 ? 1 : i < 4 ? 0 : -1)
      const traction = this.anchor + this.span * effort * cos(q) + raise + this.loadShare * field * loaded
      targetsOut[offset + 0] -= 0.43 * traction
      targetsOut[offset + 2] -= travel * (i < 2 ? 0.46 : 0.66)
      targetsOut[offset + 3] += 0.53 * traction
      targetsOut[offset + 4] += travel * 0.64
      targetsOut[offset + 5] += this.knee * (field * gate) - 0.32 * traction
      targetsOut[offset + 6] -= 0.1 * traction
      targetsOut[offset + 1] += this.footwide + this.body * (i < 2 ? 1 : i < 4 ? 0 : -1) * traction
    }
  }
}
