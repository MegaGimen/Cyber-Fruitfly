import { mean } from '../motor/connect.mjs'
import { full } from '../night/model/opponent.mjs'
import calibration from '../results/night/currents.json' with { type: 'json' }
const { tanh, max } = Math
const envelope = -Math.min(
  ...calibration.all.filter((q) => q.axis === 'extend' && q.forward === 0).map((q) => q.delta),
)
export const treatments = ['original', 'off', 'noStroke', 'noRoot', 'both']
export function connect(w, mode) {
  if (!treatments.includes(mode)) throw Error(mode)
  const a = w.flies[0],
    f = a.brain.wings,
    g = a.brain.environment.flight
  const p = a.thorax.options
  if (p.adaptation) throw Error('calibrated for unadapted path')
  const run = f.recruit.bind(f),
    activate = g.update.bind(g)
  let extra = 0
  const state = { afferent: 0, current: 0 }
  if (mode === 'original') return state
  // Add at recruitment, leaving the initiation state and muscle equations intact.
  // No effect on the non-wind term of the pre-existing wing feedback.
  g.update = (...args) => activate(...args) + extra
  f.recruit = (brain, s, cut) => {
    const air = s.windSense
    const independent = mode === 'noStroke' || mode === 'both'
    const aff = independent ? -s.dim * (mean(air.base) + mean(air.central)) : -mean(air.vertical) / p.windGain
    const root = mode === 'noRoot' || mode === 'both' ? 1 : mean(f.wingCS)
    const available =
      s.sweepFeedback && !cut.airFeedback && !cut.JOwind && !cut.windExcitation && mode !== 'off'
    const response = 0.32 * tanh(((p.complement ?? full) * max(0, aff)) / envelope)
    extra = available ? 1.2 * response * (p.multiplier ?? 1) * root * f.unloaded : 0
    state.afferent = aff
    state.current = extra
    run(brain, s, { ...cut, windExcitation: true })
    extra = 0
  }
  return state
}
