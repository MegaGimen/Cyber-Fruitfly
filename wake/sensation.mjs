import { couple, induced } from './feedback.mjs'
import { measure } from '../night/validation.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { max, sqrt } = Math
export const designs = {
  local: {},
  weak: { gain: 0.5 },
  adapted: { adapt: true },
  reversed: { gain: -1 },
  open: { gain: 0 },
}
const conditions = []
for (const seed of [40000, 40173, 40346, 30493])
  for (const gust of seed === 30493 ? [0, 1] : [0])
    for (const [mode, reflection] of Object.entries(designs))
      conditions.push({
        mode,
        seed,
        gust,
        light: 0,
        params: { reflection },
        seconds: seed === 30493 ? 150 : 75,
      })
export function check() {
  assert.equal(induced(0, 1, 1.2), 0)
  assert.equal(induced(1, 0, 1.2), 0)
  assert.equal(induced(1, 1, 0), 0)
  const base = induced(9.66, 0.78, 1.2)
  assert.ok(base > 0 && base < 50)
  assert.ok(Math.abs(induced(19.32, 1.56, 1.2) / base - sqrt(2)) < 1e-10)
  assert.ok(Math.abs(induced(9.66, 0.78, 0.6) / base - sqrt(2)) < 1e-10)
  console.log('Equivalent perturbation scale', base, 'mm/s')
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  check()
  if (!process.argv.includes('--check')) {
    const path = new URL('../results/night/perturbation.json', import.meta.url)
    let rows = []
    if (process.argv.includes('--resume')) {
      try {
        const prior = JSON.parse(await readFile(path))
        assert.deepEqual(prior.cases, conditions)
        rows = prior.rows
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    for (const q of conditions.slice(rows.length)) {
      let antenna
      const d = measure(q, (w, p) => {
        couple(w, p)
        antenna = w.flies[0].thorax.airflow
      })
      const peak = antenna.peak
      rows.push({ ...d, peakPerturbation: peak })
      await writeFile(path.pathname + '.part', JSON.stringify({ cases: conditions, rows }) + '\n')
      await rename(path.pathname + '.part', path)
      console.log(
        rows.length,
        q.seed,
        q.gust,
        q.mode,
        d.started,
        d.landed,
        d.resolved,
        d.repeat,
        d.clear,
        d.maxImpact,
        peak,
        d.cpu,
      )
    }
  }
}
