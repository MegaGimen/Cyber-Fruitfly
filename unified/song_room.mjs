// Experimental animals differ only in accessible anatomical synapses.
// The input to the new branch consists exclusively of presynaptic spikes.
import { LensRoom } from '../radial/active.mjs'
import { SharedInput, Axons, collect } from './song_current.mjs'
export function wire(a, condition, rate) {
  if (a.sex !== 'M') return
  const b = a.brain,
    chemistry = b.chemistry.bind(b)
  if (a.convergence) throw Error('duplicate projection')
  const gate = new SharedInput(),
    src = new Axons(rate)
  a.convergence = { gate, src }
  b.chemistry = (s, h, cut = {}, dt = 0.01) => {
    const body = chemistry(s, h, cut, dt)
    src.step(collect(a.rival.core), dt)
    gate.read(src, condition)
    b.chem = gate.chem
    body.pC = gate.activity.subarray(0, 11)
    body.chemicalProjection = gate.output
    return body
  }
}
export class ConvergenceRoom extends LensRoom {
  constructor(cfg, condition = null, rate = undefined) {
    super(cfg)
    this.cue = condition
    this.rate = rate
    if (condition) for (const a of this.flies) wire(a, condition, rate)
  }
  emerge(def) {
    const a = super.emerge(def)
    if (this.cue) wire(a, this.cue, this.rate)
    return a
  }
}
