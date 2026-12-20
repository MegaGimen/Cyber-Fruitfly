// Node trial runner. The model module also runs in the live browser worker.
import { conduct } from './assay.mjs'
import { fileURLToPath } from 'node:url'
const { sqrt } = Math
import { RelativeFlow, attachWind, scale } from './model/wind.mjs'
export { RelativeFlow, attachWind, scale }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      direct: {},
      moderate: { windGain: sqrt(scale) },
      matched: { windGain: scale },
      reversed: { axis: 'twist', windGain: sqrt(scale) },
      lateral: { axis: 'abduct', windGain: sqrt(scale) },
      sensory: { noReaction: true, windGain: sqrt(scale) },
      dusk: { windGain: sqrt(scale) },
    }))
      cases.push({
        seed,
        gust: 0,
        seconds: 75,
        light: 0,
        mode,
        params: { gain: 0.5, ...p },
        ...(mode === 'dusk' ? { edge: 4 } : {}),
      })
  }
  await conduct('wind', cases, attachWind)
}
