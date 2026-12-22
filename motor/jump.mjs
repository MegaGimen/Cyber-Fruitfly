// Candidate proprioceptive recruitment of the pair of TTMns and their
// tergal depressors of the trochanter (TDT). This class has no access to the
// scene, world coordinates, target, clock, altitude or flight detector.
import db from './jump-map.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
import { id as movement } from './connect.mjs'
const { min, max, abs, exp, tanh } = Math
const { groups, cells, vec, P } = projectors(db)
const clip = (x) => max(0, min(1, x))
const slot = groups.upper.map((i) => movement.raise.indexOf(i))
const side = (key) => groups[key].map((i) => cells[i][2] - 1)
const rs = side('rotator'),
  ss = side('jump'),
  ws = side('wingCS'),
  ts = side('tarsal'),
  js = side('legSense')
const chordotonal = groups.legSense.map((i) => cells[i][6] === 'chordotonal organ')
const direction = groups.rotator.map((i) => (cells[i][1].includes('posterior') ? -1 : 1))
// The peak of the unit twitch is set by an isolated force measurement.
// Shape, joint synergy and mechanical leverage remain hypotheses.
export const twitchMs = 8.2
const decay = exp(-1 / twitchMs)
const recovery = exp(-0.005)
export class JumpMuscle {
  constructor(cut = {}) {
    this.cut = cut
    for (const g in groups) this[g] = vec(g)
    this.voltage = [0, 0]
    this.calcium = [0, 0]
    this.activation = [0, 0]
    this.spikes = [0, 0]
    this.mech = vec('gfc')
    this.rotate = [0, 0]
    this.angular = [0, 0]
    this.joint = [0, 0]
    this.angle = [0, 0]
    this.pads = [0, 0]
    this.support = 0
    this.ready = [1, 1]
  }
  afferents(raise, q, vel, sen, m, G) {
    const { cut } = this
    for (let i = 0; i < 2; i++) {
      const fem = m.qaddr[14 + i * 7 + 3],
        tib = m.qaddr[14 + i * 7 + 5]
      // Measured wing and leg motion. Do not substitute intended joint
      // angles. Each local body has one free joint, all others are scalar.
      this.angular[i] += 0.45 * (clip((abs(vel[i ? G.wr : G.wl]) - 30) / 600) - this.angular[i])
      this.joint[i] = clip(abs(vel[fem - 1] - vel[tib - 1]) / 250)
      this.angle[i] = clip(abs(q[fem] + 0.1) / 0.48)
      this.pads[i] += 0.3 * (+(sen[G.feet[2 + i]] > 0) - this.pads[i])
    }
    this.project(raise)
  }
  project(raise) {
    const {cut}=this
    for (let i = 0; i < ws.length; i++) this.wingCS[i] = cut.wingCS || cut.tdtWing ? 0 : this.angular[ws[i]]
    for (let i = 0; i < ts.length; i++) this.tarsal[i] = cut.tdtFoot || cut.legTouch ? 0 : this.pads[ts[i]]
    for (let i = 0; i < js.length; i++)
      this.legSense[i] =
        cut.tdtFoot || cut.proprioception ? 0 : (chordotonal[i] ? this.joint : this.angle)[js[i]]
    // A sensory increment about the existing slower LTct / GF activity.
    // Connectivity is measured. The gating by T2 contact and wing readiness
    // is a model assumption, separately removable in the takeoff assay.
    P['wingCS>upper'](this.wingCS, this.upper.fill(0), 1 / 120)
    for (let i = 0; i < this.upper.length; i++)
      this.upper[i] = tanh(this.upper[i]) * (0.36 + 0.64 * raise[slot[i]])
    P['upper>gfc'](this.upper, this.gfc.fill(0), 1 / 56)
    P['tarsal>gfc'](this.tarsal, this.mech.fill(0), 1 / 32)
    P['legSense>gfc'](this.legSense, this.mech, 1 / 16)
    for (let i = 0; i < this.gfc.length; i++)
      this.gfc[i] = cut.tdtRelay ? 0 : tanh(this.gfc[i] * (1 + this.mech[i]))
    P['gfc>jump'](this.gfc, this.jump.fill(0), 1 / 172)
    P['upper>rotator'](this.upper, this.rotator.fill(0), 1 / 94)
    P['gfc>rotator'](this.gfc, this.rotator, 1 / 94)
    this.rotate.fill(0)
    for (let i = 0; i < this.rotator.length; i++) this.rotate[rs[i]] += direction[i] * this.rotator[i]
  }
  // One millisecond. Strong descending input can cross the threshold on
  // its own. The weaker drive can combine with the sensory branch above.
  step(input, raise, q, vel, sen, m, G) {
    this.afferents(raise, q, vel, sen, m, G)
    return this.contract(input)
  }
  contract(input){
    // Working hypothesis for coordination: simultaneous loading of both
    // tarsi facilitates recruitment. Stance is read from contact sensors,
    // never from a countdown, a scene flag or the body's altitude.
    this.support += 0.1 * (Math.sqrt(this.pads[0] * this.pads[1]) - this.support)
    // Tethered preparations can extend the legs without force on both
    // tarsi. The paired pressure gain remains in the historical control.
    const facilitation = this.unloadedContraction || this.cut.tdtStance ? 1 : this.support
    for (let i = 0; i < 2; i++) {
      const j = ss[i],
        c = input[j]
      const voltage = 0.4 * c * c * facilitation + this.jump[i] * tanh(9 * c)
      const pulse = voltage * this.ready[j] > 0.26 && this.voltage[j] <= 0.26
      const release = pulse ? 0.7 + (1 - 0.7) * c : 0
      this.spikes[j] += +pulse
      this.voltage[j] = voltage
      this.ready[j] = pulse ? 0 : 1 - (1 - this.ready[j]) * recovery
      // Impulse response (t/tau)*exp(1-t/tau). No queued trajectory.
      const transient = min(1, this.calcium[j] + release)
      this.calcium[j] = transient * decay
      this.activation[j] = min(1, decay * (this.activation[j] + (Math.E * transient) / twitchMs))
    }
    return max(...this.activation)
  }
  stiffness(m, id, value) {
    // Each position actuator has torque k*(control - angle). Update the
    // gain and restoring term together, keeping its anatomical limits.
    m.gain[10 * id] = value
    m.bias[10 * id + 1] = -value
  }
  relax(rig) {
    this.activation.fill(0)
    this.voltage.fill(0)
    this.calcium.fill(0)
    this.gfc.fill(0)
    this.pads.fill(0)
    this.support = 0
    const G = rig.rig
    for (let i = 0; i < 2; i++) {
      this.stiffness(rig.m, G.legs[16 + 7 * i], 0.8)
      this.stiffness(rig.m, G.kick[i * 2], 0.8)
      this.stiffness(rig.m, G.kick[i * 2 + 1], 0.4)
    }
  }
  apply(model, G, ctrl, input, release) {
    const active = max(...this.activation) > 0.001
    for (let i = 0; i < 2; i++) {
      const leg = 14 + i * 7,
        twist = G.legs[leg + 2],
        fem = G.kick[i * 2],
        tib = G.kick[2 * i + 1]
      // T2 pretension competes with the ongoing walking rhythm. The first
      // movable proximal segment of the model is labelled "femur".
      const pressure = clip((input[i] - 0.035) * 9) * clip(1 - release)
      if (pressure > 0.001) {
        for (let j = 0; j < 7; j++) ctrl[G.legs[leg + j]] *= 1 - pressure
        ctrl[fem] += 0.1 * pressure
        ctrl[twist] -= 0.4 * pressure
        const pad = G.adh[2 + i]
        ctrl[pad] = min(1, ctrl[pad] + 0.2 * pressure)
      }
      const a = this.activation[i],
        z = a > 0.001 ? a : 0
      const scale = 1 + 9.5 * z
      const torque = z * clip((input[i] - 0.52) * 2.3)
      ctrl[twist] += 0.62 * torque + 0.08 * z * this.rotate[i]
      if (active) {
        ctrl[fem] = a * 2
        ctrl[tib] = a * -0.6
      }
      this.stiffness(model, twist, 0.8 * (1 + 9.5 * torque))
      this.stiffness(model, fem, 0.8 * scale)
      this.stiffness(model, tib, 0.4 * scale)
    }
  }
}
