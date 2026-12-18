// Experimental T1/T3 contribution to getting off the back. The contact
// drive comes only from Recovery and the individual claw sensors. This
// alternative has no access to pose, height, elapsed time or camera.
import data from './recovery.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { P, vec, groups, cells } = projectors(data)
const { min, max, sin, PI, tanh } = Math
const clip = (x) => min(1, max(0, x))
const reach = [
  [1.66, -0.63, -0.04, 0.57, 0, 0.69, 0.5],
  [1.3, -0.31, -0.15, 0.01, 0.13, 0.72, 0.25],
]
// Infer a reference bias from the two motor pools with a common tactile
// stimulus. This is a model choice, not evidence for handedness in flies.
function preference() {
  const relay = vec('inter'),
    drive = vec('leg'),
    pool = [0, 0]
  P['skin>inter'](vec('skin').fill(1), relay, 1 / 170)
  P['inter>leg'](
    relay.map((x) => max(0, tanh(x))),
    drive,
  )
  for (let j = 0; j < drive.length; j++) pool[cells[groups.leg[j]][2] - 1] += max(0, drive[j])
  return +(pool[1] > pool[0])
}
const strong = preference()
export class Grasp {
  constructor() {
    this.hold = new Float64Array(6)
    this.active = false
  }
  relax(rig) {
    if (!this.active) return
    this.hold.fill(0)
    this.update(
      { tone: 0, legs: 0, phase: 0 },
      new Float64Array(6),
      rig,
      new Float64Array(42),
      new Float64Array(6),
    )
  }
  update(r, contacts, rig, targets, pads) {
    if (!this.active && !r.tone) return
    const G = rig.rig,
      m = rig.m
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const k = 4 * i + j
        const dominant = j === strong
        // A different phase and reach for T1 and T3. Calibration used
        // admissible joint ranges and the floor contact lever, not a root pose.
        const phase = r.phase + 0.87 + (i ? 0 : 1.77) + (dominant ? PI : -2.27)
        const x = r.tone * r.legs * (dominant ? 1 : 0.25) * clip(0.82 + 1.41 * sin(phase))
        // Continue to pull against the individual tarsus as load drops.
        const hold = max(0.65 * this.hold[k], r.tone * r.legs * contacts[k])
        this.hold[k] = hold < 0.001 ? 0 : hold
        const y = this.hold[k] * clip(1 - r.tone)
        for (let q = 0; q < 7; q++) {
          const z = k * 7 + q,
            act = 10 * G.legs[z]
          targets[z] += reach[i][q] * x * (i ? 1 : 1.3) - r.tone * targets[z]
          const value = (q >= 5 ? 0.4 : 0.8) * (1 + 3.5 * x + 3.5 * y)
          m.gain[act] = value
          m.bias[act + 1] = -value
        }
        m.gain[10 * G.adh[k]] = 0.985 * (1 + 1.25 * max(r.tone, this.hold[k]))
        pads[k] = max(pads[k], r.tone * r.legs, this.hold[k])
      }
    this.active = Boolean(r.tone || this.hold.some(Boolean))
  }
}
