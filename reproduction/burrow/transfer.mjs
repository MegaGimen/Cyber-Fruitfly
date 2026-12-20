// Alternative interpretation of accumulated work. Elastic deformation is
// required to do work on each stroke. Egg advancement persists between
// strokes and dissipates when the tip retracts. It is expressed in the
// same units as the original force fraction used by Ovaries.deposit.
import { CompliantTip, install } from './probe.mjs'
export class TravelTip extends CompliantTip {
  sense(a, substrates, c, t, dt = 0.01) {
    const input = super.sense(a, substrates, c, t, dt)
    // No site identity, genotype or mating history is available here.
    // Contact is still required and supplied by the mechanical sensor.
    if (this.contact) this.contact.compliance = this.penetration
    return input
  }
}
export function installTravel(w) {
  install(w)
  w.female.reproductive.sensor = new TravelTip()
  return w
}
