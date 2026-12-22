// One preparation for ongoing observation. Biological interventions are
// separate constructor arguments available only in the offline assays.
import { Local, TerminalLobe, indices } from './terminal.mjs'
import { FreeMuscleRoom } from './stance.mjs'
import units from './measure.json' with { type: 'json' }
export class Converging {
  constructor(motion, options = {}) {
    this.motion = motion
    this.local = new Local(!options.fixedBaseline)
    this.lobe = new TerminalLobe(options.localTerminal)
    this.raw = new Float64Array(126)
    this.max = this.lobe.max
    this.sum = this.lobe.sum
    this.value = this.lobe.value
    this.variance = options.rawInput
    this.units = this.variance ? { t: 1, l: 1, lc4: units.raw } : units
  }
  prime(x) {
    this.local.prime(x)
  }
  step(x, cut) {
    this.local.step(x, this.motion, cut)
    this.local.read(this.raw, this.units, cut)
    return this.lobe.step(this.raw, this.units.lc4, cut)
  }
  project(dest) {
    for (let i = 0; i < indices.length; i++) dest[indices[i]] = this.value[i]
  }
}
export class LensRoom extends FreeMuscleRoom {
  constructor(cfg, options = {}) {
    super(cfg, { ...options, afferent: Converging })
  }
}
