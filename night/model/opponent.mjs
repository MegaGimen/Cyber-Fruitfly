// In darkness a relative-air signal could modulate the gain of a
// previously established flight-persistence input. This branch does
// not set any body coordinate, collision response, pitch, muscle or force.
import { coupled, FlightWithSense, middle } from '../coupled.mjs'
import calibration from '../../results/night/currents.json' with { type: 'json' }
import { mean } from '../../motor/connect.mjs'
const { expm1, tanh, max } = Math
export const full = calibration.gains[2]
const envelope = -Math.min(
  ...calibration.all.filter((q) => q.axis === 'extend' && q.forward === 0).map((q) => q.delta),
)
export class OpponentWings extends FlightWithSense {
  recruit(brain, s, cut) {
    // The wind-sensitive projection already includes the detected ambient
    // contrast loss. Use only this scalar after central and direct synapses.
    const base = s.sweepFeedback
    const p = this.source.options
    const aff = -mean(s.windSense.vertical) / p.windGain
    const scale = p.complement ?? full
    const effective = aff - (p.adaptation ?? 0) * this.bias
    this.bias += -expm1(-s.epochSeconds / 0.5) * (aff - this.bias)
    const feedback = 0.32 * tanh((scale * max(0, effective)) / envelope)
    const alternation = cut.windExcitation || cut.JOwind ? 0 : feedback
    // Same 1.2 scale and 0.32 range as the existing change in optical
    // input. Gain is expressed relative to this independent reference.
    s.sweepFeedback = base + 1.2 * alternation * (p.multiplier ?? 1)
    super.recruit(brain, s, cut)
    s.sweepFeedback = base
  }
}
export function opponent(w, params = {}) {
  const opts = { sweep: 0, windGain: middle, ...params }
  if (!(opts.windGain > 0)) throw Error('positive transfer required')
  coupled(w, opts)
  for (const a of w.flies)
    Object.assign(Object.setPrototypeOf(a.brain.wings, OpponentWings.prototype), { bias: 0 })
  return w
}
