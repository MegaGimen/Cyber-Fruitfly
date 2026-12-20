import { conduct } from './assay.mjs'
import { coupled } from './coupled.mjs'
import { fileURLToPath } from 'node:url'
const branches = {
  noStrain: { params: { sweep: 0 } },
  feedback: {},
  fast: { params: { tau: 0.01 } },
  slow: { params: { tau: 0.05 } },
  weak: { params: { sweep: 0.5 } },
  relay: { params: { pressure: true } },
  constant: { params: { global: true } },
  light: { light: 1, params: { global: true } },
  blocked: { cut: { sweep: true } },
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, opts] of Object.entries(branches)) {
      cases.push({ mode, seed, seconds: 75, light: 0, gust: 0, ...opts })
    }
  }
  await conduct('root-strain', cases, coupled)
}
