// Steady gain hypothesis from the three within-driver humidity series.
// No target data, direction, outcome or action enters the transducer.
import calibration from './channels.json' with { type: 'json' }
const { IR8a, IR68a, IR40a } = calibration
const range = ([a, b], value) => a + (b - a) * value
const bound = (x) => Math.min(1, Math.max(0, x))
const base = -IR8a[1] / (IR8a[0] - IR8a[1])
export class Moisture {
  constructor(projection = null) {
    this.projection = projection
    this.contrast = 0
    this.rest = base
    this.ir8 = 0
    this.ir68 = 0
    this.ir40 = 0
  }
  sense(s, cut, rate, dp) {
    const thirsty = bound(s.thirst)
    this.ir8 = range(IR8a, cut.Lkr ? 0 : thirsty)
    this.ir68 = range(IR68a, thirsty)
    this.ir40 = range(IR40a, thirsty)
    for (let side = 0; side < 2; side++) {
      const h = bound(s.humidity[side] / 100)
      const off = cut.hygro || (!side ? cut.sacculusL : cut.sacculusR)
      rate[4 + side] = off || cut.dry ? 0 : 0.19 * (1 - h) * this.ir40
      rate[6 + side] = off || cut.moist ? 0 : 0.66 * h * this.ir68
      dp[side] = off || cut.IR8a ? 0 : bound(this.rest + (1 - this.rest) * h * this.ir8)
    }
    const r4 = rate[4] - rate[5],
      r5 = rate[6] - rate[7],
      rd = dp[0] - dp[1]
    // Compare a matrix-only test with the published functional polarity.
    // The latter explicitly retains the original population hypothesis.
    this.contrast = this.projection
      ? this.projection[0] * r4 + this.projection[1] * r5 + this.projection[2] * rd
      : r5 - r4 - rd
    return this.contrast
  }
}
export function transduce(a, projection = null) {
  const b = a.brain.environment
  if (b.moisture) throw Error('重复湿度传入')
  b.moisture = new Moisture(projection)
  return b.moisture
}
