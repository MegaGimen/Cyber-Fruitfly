// Treat antennal feedback as a fast component on top of the slowly
// adjusted population baseline. The pressure projection is unchanged.
import { attachWind } from './wind.mjs'
import { conduct } from './assay.mjs'
import calibration from '../results/night/currents.json' with { type: 'json' }
import { fileURLToPath } from 'node:url'
import { mean } from '../motor/connect.mjs'
const { expm1, tanh, max, min, sqrt } = Math
const h = calibration.all.filter((q) => q.axis === 'extend' && q.forward === 0)
const dep = max(...h.map((q) => q.delta)),
  hyp = -min(...h.map((q) => q.delta))
const k = calibration.gains[2]
// One scale for both directions; use the envelope of the optic current
// as a soft bound. The mechanics cannot access this calibration trial.
export function attachTransient(w, params = {}) {
  attachWind(w, { ...params, windGain: 1 })
  for (const a of w.flies) {
    const t = a.thorax,
      o = t.airflow,
      feedback = t.feedback.bind(t)
    o.bias = new Float64Array(2)
    o.mechanicalScale = params.relative ?? sqrt(k)
    o.meanTime = params.adapt ?? 0.5
    o.delay = params.delay ?? 0.05
    o.charge = 0
    const f = a.brain.wings
    const aff = f.afferents.bind(f)
    f.afferents = (s, l, c) => {
      const saved = s.dim
      s.dim = o.charge
      aff(s, l, c)
      s.dim = saved
    }
    t.feedback = (agent, s, cut) => {
      const elapsed = (w.ms - t.brightness.stamp) * 0.001
      feedback(agent, s, cut)
      o.charge += o.delay === 0 ? s.dim - o.charge : -expm1(-elapsed / o.delay) * (s.dim - o.charge)
      const fast = o.vertical
      const common = mean(fast)
      for (let i = 0; i < 2; i++) {
        const u = params.independent ? fast[i] : common
        const mod = u - (cut.staticWind ? 0 : o.bias[i])
        o.bias[i] += -expm1(-elapsed / o.meanTime) * (u - o.bias[i])
        const span = mod >= 0 ? dep : hyp
        fast[i] = span * tanh((o.mechanicalScale * mod) / span)
      }
    }
  }
  return w
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      reduced: {},
      fullCurrent: { relative: k },
      middle: { relative: k ** 0.75 },
      shorter: { adapt: 0.16, relative: k ** 0.75 },
      independent: { relative: k ** 0.75, independent: true },
      noImpulse: { relative: k ** 0.75, noReaction: true },
      steady: { relative: k ** 0.75 },
      dusk: { relative: k ** 0.75 },
    }))
      cases.push({
        seed,
        gust: 0,
        seconds: 75,
        light: 0,
        mode,
        params: { gain: 0.5, ...p },
        ...(mode === 'dusk' ? { edge: 4 } : {}),
        ...(mode === 'steady' ? { cut: { staticWind: true } } : {}),
      })
  }
  await conduct('dynamic', cases, attachTransient)
}
