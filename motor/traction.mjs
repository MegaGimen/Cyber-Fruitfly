// Candidate load-dependent recruitment of front and hind leg muscles.
// It can access only the existing pressure reflex, local joint sensors and
// contacts. It has no root position, world orientation or trial time input.
import feedback from './traction.json' with { type: 'json' }
import recovery from './recovery.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
import { Grasp } from './grasp.mjs'

const { groups, cells, P, vec } = projectors(feedback)
const relayToMotor = projectors(recovery).P['inter>leg']
const { max, min, abs, tanh } = Math
const clip = (x) => min(1, max(0, x))
const index = (name) => groups[name].map((i) => 2 * cells[i][5] + cells[i][2] - 1)
const proprio = index('legs')
const foot = index('pad')
const motor = index('leg')
const lineage = groups.leg.map((i) => cells[i][7] === '15B')
const tendon = groups.leg.map((i) => cells[i][1].includes('ltm'))
const limb = [0, 1, 4, 5]

// Reuse the pressure relays and the exact motor ordering in recovery.json.
// A separate state holds the extra recurrent input during a loaded reach.
export class LoadResponse {
  constructor() {
    this.inter = vec('inter')
    this.recurrent = vec('inter')
    this.legs = vec('legs')
    this.pad = vec('pad')
    this.joint = vec('leg')
    this.touch = vec('leg')
    this.premotor = vec('leg')
    this.motor = vec('leg')
    this.flexors = new Float64Array(6)
    this.tendons = new Float64Array(6)
  }
  update(r, contact, rig, cut) {
    const { m, d } = rig
    // The labels do not specify each afferent's angle preference. Position,
    // angular speed, joint-limit proximity and claw contact are estimates.
    for (let i = 0; i < proprio.length; i++) {
      const j = proprio[i],
        kind = cells[groups.legs[i]][6]
      const tibia = m.qaddr[7 * j + 5],
        coxa = m.qaddr[7 * j]
      const signal =
        kind === 'campaniform sensilla'
          ? contact[j]
          : kind === 'hair plate'
            ? abs(d.qpos[coxa]) / 1.65
            : (0.75 * max(0, d.qpos[tibia])) / 1.3 + 0.25 * min(1, abs(d.qvel[tibia - 1]) / 110)
      this.legs[i] = cut.proprioception || cut.clawPosition ? 0 : clip(signal)
    }
    for (let i = 0; i < foot.length; i++) this.pad[i] = cut.bristle || cut.clawTouch ? 0 : contact[foot[i]]
    const buf = this.recurrent.fill(0)
    if (!cut.clawRelay) P['inter>inter'](this.inter, buf, 1 / 400)
    P['legs>inter'](this.legs, buf, 1 / 80)
    P['pad>inter'](this.pad, buf, 1 / 60)
    for (let i = 0; i < this.inter.length; i++) {
      this.inter[i] += 0.35 * (clip(tanh(r.inter[i] + buf[i])) - this.inter[i])
    }
    relayToMotor(this.inter, this.premotor.fill(0))
    P['legs>leg'](this.legs, this.joint.fill(0))
    P['pad>leg'](this.pad, this.touch.fill(0))
    this.flexors.fill(0)
    this.tendons.fill(0)
    for (let i = 0; i < motor.length; i++) {
      const j = motor[i]
      // 15B is a lineage, not an assertion that every cell is a member of
      // the experimentally manipulated subset. Keep inhibitory terms signed.
      const active = lineage[i] && !cut.legMN && !(j >= 4 && cut.hind15B)
      const v = active ? tanh((this.premotor[i] + this.touch[i] + this.joint[i]) / 16) : 0
      this.motor[i] = v
      const pool = tendon[i] ? this.tendons : this.flexors
      pool[j] += max(0, v)
    }
    let response = 0
    for (const j of limb) response = max(response, tanh(0.45 * this.flexors[j] + 0.7 * this.tendons[j]))
    return response
  }
}
export class FeedbackGrip {
  constructor(cut = {}) {
    this.cut = cut
    this.claw = new Grasp()
    this.hold = this.claw.hold
    this.drive = new LoadResponse()
    this.basicTargets = new Float64Array(42)
    this.basicPads = new Float64Array(6)
    this.force = 0
    this.fraction = 0
    this.rate = 0.065
  }
  relax(rig) {
    this.claw.relax(rig)
    this.force = this.fraction = 0
    this.drive.inter.fill(0)
  }
  update(r, contact, rig, targets, pads) {
    if (!r.tone && !this.fraction && !this.force) return
    const input = this.drive.update(r, contact, rig, this.cut)
    // Coincidence between dorsal pressure and local flexor/tendon activity.
    // The time constant, threshold, saturation and actuator mixture are
    // effective model parameters. No deadline, fixed pose or free-body torque.
    this.force += this.rate * (r.legs * r.tone * input - this.force)
    if (this.force < 1e-5) this.force = 0
    const fraction = clip((this.force - 0.23) / 0.38)
    if (!fraction) {
      if (this.fraction) this.claw.relax(rig)
      this.fraction = 0
      if (!this.force && !r.tone) {
        this.drive.inter.fill(0)
        this.drive.motor.fill(0)
        this.drive.flexors.fill(0)
        this.drive.tendons.fill(0)
      }
      r.reach(targets, pads)
      return
    }
    this.basicTargets.set(targets)
    this.basicPads.set(pads)
    r.reach(this.basicTargets, this.basicPads)
    this.claw.update(r, contact, rig, targets, pads)
    const { rig: G, m } = rig
    for (let j = 0; j < 6; j++) pads[j] = this.basicPads[j] + fraction * (pads[j] - this.basicPads[j])
    for (const i of limb) {
      const k = 10 * G.adh[i]
      m.gain[k] = 0.985 + fraction * (m.gain[k] - 0.985)
      for (let j = 0; j < 7; j++) {
        const idx = 7 * i + j,
          key = 10 * G.legs[idx],
          gain = j >= 5 ? 0.4 : 0.8
        targets[idx] = this.basicTargets[idx] + fraction * (targets[idx] - this.basicTargets[idx])
        const value = gain + fraction * (m.gain[key] - gain)
        m.gain[key] = value
        m.bias[key + 1] = -value
      }
    }
    this.fraction = fraction
  }
}
