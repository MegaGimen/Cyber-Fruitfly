// A uniform field can remove directional information without silencing
// the resting input to vertical-system cells. No image survives blackout.
import { MotionVision, imageBuffer } from '../motor/retina.mjs'
import { WindCircuit } from '../motor/periphery.mjs'
import { attach } from './vision.mjs'
import { fileURLToPath } from 'node:url'
import { conduct } from './assay.mjs'
const { cos, sin } = Math
const flat = imageBuffer()
export class BlankField extends MotionVision {
  update(input, flow, cut) {
    if (cut.blind && !cut.blankSilenced && this.light.contrastLoss > 0) {
      if (!this.noImage) {
        this.ready = false
        this.noImage = true
      }
      // Never pass scene geometry, optic flow or direction to the dark retina.
      super.update(flat, flow, this.uniformCut)
      return
    }
    if (this.noImage) {
      this.noImage = false
      this.ready = false
    }
    super.update(input, flow, cut)
  }
}
class Anemometer extends WindCircuit {
  measure(a, env, s, cut) {
    // The direction of each arista in the horizontal projection follows the
    // joint preparation. Tilt is a hypothesized vertical component in radians.
    const v = a.body.vx - env.windX,
      u = a.body.vy - env.windY
    for (let j = 0; j < 2; j++) {
      const q = a.yaw + (j ? -0.78 : 0.78)
      this.air[j] = cos(this.tilt) * (v * cos(q) + u * sin(q)) + sin(this.tilt) * (a.vz - (env.windZ ?? 0))
    }
    super.sample(this.air, s.stroke, cut)
    // An experimental relative weighting of mechanical signals under low
    // contrast. Diurnal weighting remains zero in this supplemental arm.
    for (const x of [this.vertical, this.bank]) {
      for (let j = 0; j < x.length; j++) x[j] *= s.dim * this.gain
    }
    s.windSense = this
  }
}
export function attachBlank(w, params = {}) {
  attach(w, params)
  for (const a of w.flies) {
    const wings = a.brain.wings
    wings.vision = Object.assign(new BlankField(), wings.vision, {
      uniformCut: { ...w.cut },
      light: a.thorax.brightness,
    })
    if (params.antenna != null) {
      const organ = Object.assign(new Anemometer(), {
        tilt: params.antenna,
        air: [0, 0],
        gain: params.anemometer ?? 1,
      })
      const input = a.thorax.feedback.bind(a.thorax)
      a.thorax.feedback = (agent, s, cut) => {
        input(agent, s, cut)
        organ.measure(agent, w.env, s, cut)
      }
    }
  }
  return w
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346])
    for (const [mode, params] of Object.entries({
      flat: {},
      horizontal: { antenna: 0 },
      up: { antenna: 0.5 },
      down: { antenna: -0.5 },
      open: { gain: 0 },
      moderate: { gain: 0.5 },
    }))
      cases.push({ seed, mode, params, light: 0, gust: 0, seconds: 75 })
  await conduct('uniform', cases, attachBlank)
}
