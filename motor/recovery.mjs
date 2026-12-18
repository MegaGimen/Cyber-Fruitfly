// A candidate pressure reflex. This is not a resolved biological self-righting
// circuit. The sign and number of chemical contacts are from the specimen.
import data from './recovery.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { P, vec, groups, cells, relax } = projectors(data)
const { max, min, tanh, sin, PI } = Math
const side = groups.skin.map((i) => cells[i][2] - 1)
const clip = (x) => min(1, max(0, x))
const fore = [1.65, -0.35, 0, 0, 0, 0.1, 0.4],
  hind = [1.25, -0.55, -0.13, -0.58, 0.1, 0.37, 0.6]
export class Recovery {
  constructor() {
    this.skin = vec('skin')
    this.syn = vec('inter')
    this.inter = vec('inter')
    this.leg = vec('leg')
    this.wing = vec('wing')
    this.tone = this.legs = this.wings = this.phase = this.left = this.right = 0
    this.effort = 0
    this.change = 1
    this.gain = 0.106
    this.depth = 1
    this.footGain = 1
    this.difference = 0.14
    this.bias = 0
    this.rate = 7
    this.swing = 0.67
    this.span = 0.69
    this.weak = 0.39
    this.tilt = 0
    this.sensitivity = 0.95
    this.fatigue = 0
    this.shift = 0
    this.one = 0.55
  }
  sense(p, cut, noise = 0) {
    if (!p[0] && !p[1] && !this.tone) return
    const { skin, inter, leg, wing } = this
    for (let i = 0; i < skin.length; i++) skin[i] = cut.bristle || cut.righting ? 0 : p[side[i]]
    P['skin>inter'](skin, this.syn.fill(0), 1 / 170)
    relax(inter, this.syn, 0.85)
    P['inter>leg'](inter, leg.fill(0))
    P['inter>wing'](inter, wing.fill(0))
    // Recruitment and suppression in an antagonistic pool. The signs are
    // retained up to each motor cell. Net muscle actions remain inferred.
    let brake = 0,
      support = 0
    for (const x of leg) brake += max(0, -x)
    for (const x of wing) support += max(0, x)
    this.legs = cut.legMN ? 0 : tanh(brake / 360)
    // Use the specimen's left/right recruitment imbalance in b1, b2, tp2.
    const lateral = wing[0] + wing[2] + wing[12] - wing[1] - wing[3] - wing[13]
    this.bias += 0.55 * (tanh(lateral / 72 + 2.2 * this.bias) - this.bias)
    const contact = max(p[0], p[1])
    const load = clip(2 * contact)
    this.tilt = 0.5 + 0.5 * tanh(55 * (this.sensitivity - contact))
    this.shift += 0.9 * (load - this.shift)
    this.wings = cut.noRightingWing ? 0 : tanh(support / 360) * this.shift
    this.tone += 0.47 * (max(this.legs, this.wings) - this.tone)
    if (this.tone < 1e-5) {
      this.tone = 0
      this.phase = 0
      this.fatigue = 0
      return
    }
    this.fatigue += 0.073 * (this.tone - this.fatigue)
    this.effort += 0.17 * (noise - this.effort)
    this.phase = (this.phase + 0.01 * 2 * PI * this.rate) % (4 * PI)
    this.right =
      clip(this.swing + this.span * sin(this.phase)) *
      this.tone *
      clip(1 - this.one * max(0, -this.bias) * 1.4)
    this.left =
      clip(this.swing - this.span * sin(this.phase)) *
      this.tone *
      clip(1 - this.one * max(0, this.bias) * 1.4)
  }
  reach(target, pads) {
    if (!this.tone) return
    for (let i = 0; i < 2; i++) {
      const a = (i ? this.right : this.left) * this.legs * this.footGain
      for (let j = 0; j < 7; j++) {
        const k = i * 7 + j
        target[k] += a * fore[j] - this.tone * target[k]
        target[k + 28] += a * hind[j] - this.tone * target[k + 28]
      }
    }
    for (let j = 0; j < 6; j++) pads[j] = max(pads[j], this.legs * this.tone)
  }
  open(G, pose, ctrl) {
    const recovery = clip(1.75 * this.fatigue - 0.37) * (1.6 + 1.8 * sin(0.5 * this.phase - 1.2))
    const variation = this.change * clip(this.fatigue * 1.7 - 0.35) * tanh(this.effort * 6)
    const strength =
      this.wings * this.gain * (1 - this.weak * this.tilt) * max(0, 1 - recovery) * (1 + variation * 0.6)
    const rest = G.override.qpos_spring
    for (let i = 0; i < 6; i++) {
      const j = G.idx[i]
      const x =
        i % 3 === 0 ? -1.5 - this.tilt * 0.88 : i % 3 === 1 ? -1.1 + 0.33 * this.tilt : 1.6 + 0.22 * this.tilt
      ctrl[G.acts[i]] +=
        strength *
        (1 + (i < 3 ? 1 : -1) * (this.difference * this.bias + variation * 0.33)) *
        (rest[j] + this.depth * x - pose[j])
    }
  }
}
