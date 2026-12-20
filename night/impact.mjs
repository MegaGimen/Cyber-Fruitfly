// Node trial runner. The model module also runs in the live browser worker.
import { conduct } from './assay.mjs'
import { fileURLToPath } from 'node:url'

import { WingImpact, attachImpulse } from './model/impact.mjs'
export { WingImpact, attachImpulse }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, params] of Object.entries({
      impulse: { gain: 0.5 },
      previousLoss: { gain: 0.5, originalLoss: true },
      energyOnly: { gain: 0.5, noReaction: true },
      bright: { gain: 0.5 },
      highGate: { gain: 1 },
    }))
      cases.push({ mode, params, seed, light: +(mode === 'bright'), gust: 0, seconds: 75 })
  }
  await conduct('impacts', cases, attachImpulse)
}
