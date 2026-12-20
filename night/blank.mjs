// Node trial runner. The model module also runs in the live browser worker.
import { fileURLToPath } from 'node:url'
import { conduct } from './assay.mjs'

import { BlankField, attachBlank } from './model/blank.mjs'
export { BlankField, attachBlank }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346])
    for (const [mode, params] of Object.entries({
      flat: {},
      horizontal: { antenna: 0 },
      up: { antenna: 0.5 },
      down: { antenna: -0.5 },
      open: { gain: 0 },
      moderate: { gain: 0.5 },
    }))
      cases.push({ seed, mode, params, light: 0, gust: 0, seconds: 75 })
  await conduct('uniform', cases, attachBlank)
}
