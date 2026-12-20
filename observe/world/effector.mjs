// Local consistency between the CNS motor pools and the articulated plant.
// No food locations, labels, clock or obstacle coordinates enter this class.
const { min, max, abs, cos, sin, PI, hypot, exp, tanh } = Math
const clip = (x, a = 0, b = 1) => min(b, max(a, x))
export class Hinge {
  constructor(G) {
    this.G = G
    this.presets = null
    this.groundGain = 0.92
    this.smoothing = 0.7
    this.stepGain = 1
    this.rollGain = 0.031
    this.yawGain = 0.045
    this.twist = 0.017
    this.shortening = 0.94
    this.amplitude = 1
    this.burst = 0.08
    this.flare = 0.06
    this.flow = 0
    this.slowing = 0
    this.braking = 0.21
    this.protraction = 1
    this.adhesion = 0.52
    this.reach = new Float64Array(6)
    this.bank = 0
  }
  link(a, drive, rig, cut = {}) {
    const { G } = this,
      b = a.brain
    const steering = b.wings.bank[0] - b.wings.bank[1]
    this.bank += 0.47 * (steering - this.bank)
    const pressure = b.landing
    const use = max(b.alarm, b.environment.initiation || 0)
    const recruitment = 1 + this.burst * use
    // Local mechanical hypothesis. At higher shortening speed the same
    // steering muscle activation shifts the available stroke further.
    // Use the actual contraction and thoracic rhythm, never height or air T.
    const u = a.command
    const brake = 0.125 * (u.i1L + u.i1R) + 0.168 * (u.i2L + u.i2R) + 0.075 * (u.b3L + u.b3R)
    for (const wing of drive.wings) {
      const shortening = max(0, (2 * PI * wing[0]) / G.omega - 1.045)
      this.amplitude = 1 / (1 + this.shortening * brake * shortening)
      wing[1] *= recruitment * this.amplitude
      wing[2] *= recruitment * this.amplitude
    }
    this.flow += 0.22 * (pressure - this.flow)
    this.slowing += 0.45 * (b.wings.reach * clip(b.environment.landing * 2.5) - this.slowing)
    drive.adjust = (targets, pads, ctrl) => {
      for (let i = 0; i < 2; i++) ctrl[G.antennaAct[i]] = a.windSense.position[i]
      for (let i = 0; i < 6; i++) {
        // Modulate the full stride, including flexion, not just coxa yaw.
        const x = drive.stride[i],
          amp = this.groundGain
        for (let j = 0; j < 7; j++) {
          const rest = G.g[0][i][j] * drive.recruit[i]
          const k = i * 7 + j
          targets[k] = rest + (targets[k] - rest) * amp * (j ? 1 + this.stepGain * (x - 1) : 1)
        }
      }
      a.care.reach(targets, pads)
      a.notum?.reach(targets, pads)
      if (a.grip) a.grip.update(a.recovery, a.physical.pads, rig, targets, pads)
      else a.recovery.reach(targets, pads)
      a.attachment?.update(b.legs, rig, a.physical.pads, cut, pads, targets)
      if (!this.presets) this.presets = targets.slice()
      for (let k = 0; k < 42; k++)
        targets[k] = this.presets[k] += this.smoothing * (targets[k] - this.presets[k])
    }
    // Flexion includes joint limits and contact forces. Recruitment is the
    // projected tarsal levator / tibial extensor signal of each leg.
    drive.legLoads = (ctrl, release, wing) => {
      for (let i = 0; i < 6; i++) {
        const lever = this.protraction * tanh(drive.extension[i] * 2.1) * clip(wing)
        const a = (this.reach[i] += 0.09 * (lever - this.reach[i]))
        if (i < 2) {
          const k = i * 7,
            j = G.legs
          ctrl[j[k]] += 0.43 * a
          ctrl[j[k + 1]] -= 0.24 * a
          ctrl[j[k + 2]] += 0.23 * a
          ctrl[j[k + 4]] -= 0.12 * a
          ctrl[j[k + 5]] += 0.38 * a
          ctrl[j[k + 6]] += 0.16 * a
        }
        // Adhesive actuators exert force only in contact.
        ctrl[G.adh[i]] = max(ctrl[G.adh[i]], this.adhesion * a)
      }
    }
    const baseLoads = drive.legLoads
    if (a.attachment)
      drive.legLoads = (ctrl, release, wing) => {
        baseLoads(ctrl, release, wing)
        a.attachment.sole(ctrl, rig, release, cut)
      }
    drive.hingeLoads = (ctrl, s, active, v, U, dt) => {
      if (!active) {
        if (a.recovery.tone) a.recovery.open(G, a.physical.pose, ctrl)
        // Tonic preparatory torque can open the wings before oscillation.
        // It cannot impart an impulse directly to the free joint.
        const prepare = b.environment.flight
        for (let i = 0; i < 2; i++) {
          const m = prepare.lift[i] * prepare.raiseGain
          const k = 3 * i
          const rest = G.override.qpos_spring
          ctrl[G.acts[k]] += m * (rest[G.idx[k]] - 0.91 - a.physical.pose[G.idx[k]])
          ctrl[G.acts[k + 1]] += m * (rest[G.idx[k + 1]] - 0.53 - a.physical.pose[G.idx[k + 1]])
          ctrl[G.acts[k + 2]] += m * (rest[G.idx[k + 2]] + 0.72 - a.physical.pose[G.idx[k + 2]])
        }
        const court = a.court
        const motor = max(court.left, court.right)
        if (motor > 1e-4) {
          const wave = court.vibration(dt, a.thermal.wbf)
          for (let i = 0; i < 2; i++) {
            const j = i * 3,
              intensity = i ? court.right : court.left
            const rest = G.override.qpos_spring
            const target = [
              rest[G.idx[j]] - 1.06 * intensity,
              rest[G.idx[j + 1]] - 0.3 * intensity,
              rest[G.idx[j + 2]] + 0.52 * intensity,
            ]
            for (let k = 0; k < 3; k++) {
              const joint = G.idx[j + k]
              ctrl[G.acts[j + k]] += 0.026 * motor * (target[k] - a.physical.pose[joint])
            }
            ctrl[G.acts[j + 1]] += 0.025 * intensity * wave
          }
        }
        return
      }
      // Signed differential feather, elevation and sweep adjust aerodynamic
      // torque according to the phase of the stroke.
      const c = cos((2 * PI * s.phase) / G.cycle.length),
        d = this.bank
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1,
          j = i * 3
        const turn = d * side
        ctrl[G.acts[j]] = clip(
          ctrl[G.acts[j]] +
            c * this.rollGain * turn -
            0.073 * this.flow -
            this.flare * use -
            this.braking * this.slowing,
          -1,
          1,
        )
        ctrl[G.acts[j + 1]] = clip(ctrl[G.acts[j + 1]] - c * this.yawGain * turn, -1, 1)
        ctrl[G.acts[j + 2]] = clip(ctrl[G.acts[j + 2]] + this.twist * turn, -1, 1)
      }
    }
  }
}
