// Additional sensory currents before the native stance and muscle solve.
// Designed for a separate articulated assay. No change to the registered
// survival model or to the controller used in the prior screen study.
import { Panorama } from './retina.mjs'
import { Approach } from './circuit.mjs'
import { clip } from '../motor/connect.mjs'
import { Legs } from '../motor/legs.mjs'
import { EnvironmentCircuit } from '../motor/periphery.mjs'
const { min, max } = Math
export class VisualLegs extends Legs {
  touchDrive(s, cut) {
    const v = this.image
    // This is the same four-cell MDN vector as the bristle circuit. Include
    // a separate current before the 0.27 settling step in Legs.touchDrive.
    if (v.observation > 1e-12 && !cut.MDN) {
      this.touchActive = true
      // The stance fraction across six tarsi is approximately 1/2
      // during tripod gait. One loaded tripod can provide full support.
      const supported = v.tripod && !cut.tripodGain ? clip(2 * s.foot) : s.foot
      for (let j = 0; j < this.mdn.length; j++)
        this.mdn[j] = clip(this.mdn[j] + (0.27 / 0.73) * v.backward[j] * supported)
    }
    super.touchDrive(s, cut)
  }
}
class VisualEnvironment extends EnvironmentCircuit {
  premotor(b, s, cut) {
    this.brake = this.underlying
    super.premotor(b, s, cut)
    this.underlying = this.brake
    this.brake = clip(this.brake + (1 - this.brake) * this.image.slowing * s.foot)
  }
}
export function attach(w, options) {
  for (const a of w.flies) {
    const b = a.brain
    const image = new Approach(options),
      view = new Panorama()
    b.legs = Object.assign(new VisualLegs(), b.legs, { image })
    b.environment = Object.assign(new VisualEnvironment(), b.environment, {
      image,
      underlying: b.environment.brake,
    })
    const retinal = a.eye.sense.bind(a.eye)
    a.eye.sense = (world, v, s) => {
      retinal(world, v, s)
      view.render(world, v)
      image.read(view, s.rotation ?? 0, 0.01, world.cut)
    }
  }
  return w
}
