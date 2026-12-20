// Node trial runner. The model module also runs in the live browser worker.
import { fileURLToPath } from 'node:url'
import { conduct } from './assay.mjs'

import { attachPower, powerStep, characteristic } from './model/power.mjs'
export { attachPower, powerStep, characteristic }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      base: { cut: { additionalPower: true } },
      unit: { params: { scale: 1 } },
      natural: {},
      half: { params: { scale: 0.5 * characteristic } },
      double: { params: { scale: 2 * characteristic } },
      driveOnly: { cut: { strainBoost: true } },
      boostOnly: { cut: { strainDrive: true } },
      cancelled: { cut: { powerRelay: true } },
      dusk: { edge: 4 },
    })) {
      cases.push({ seed, mode, light: 0, gust: 0, seconds: 75, ...p })
    }
  }
  if (process.argv.includes('--quick')) await conduct('wing-load-pilot', cases.slice(0, 9), attachPower)
  else await conduct('wing-load', cases, attachPower)
}
