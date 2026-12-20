// Node trial runner. The model module also runs in the live browser worker.
import { conduct } from './assay.mjs'
import { fileURLToPath } from 'node:url'
import { middle } from './coupled.mjs'
import { opponent, OpponentWings, full } from './model/opponent.mjs'
export { opponent, OpponentWings, full }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      matched: {},
      partial: { complement: full ** 0.75 },
      moderate: { complement: middle },
      convex: { multiplier: 0.5 },
      adapted: { adaptation: 1 },
      both: { windGain: full },
      independent: { windGain: 1 },
      constant: { gain: 0.5 },
    })) {
      cases.push({
        mode,
        params: p,
        seed,
        light: 0,
        gust: 0,
        seconds: 75,
        ...(mode === 'constant' ? { cut: { windExcitation: true } } : {}),
      })
    }
  }
  await conduct('opponent', cases, opponent)
}
