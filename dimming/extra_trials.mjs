import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { install } from '../wake/field.mjs'
import { measure, plan, monitorLabels } from '../night/validation.mjs'
import { removeDirect } from './extra.mjs'
const folder = new URL('../results/night/extra/', import.meta.url)
await mkdir(folder, { recursive: true })
assert.deepEqual(await seal(), lock)
const seeds = Array.from({ length: 6 }, (_, i) =>
  createHash('sha256')
    .update('cyber-fruitfly/extra-1/' + (i + 1))
    .digest()
    .readUInt32BE(),
)
const h = createHash('sha256')
for (const key of ['EXTRA.md', 'extra_trials.mjs', 'extra.mjs', '../wake/registration.json'])
  h.update(await readFile(new URL(key, import.meta.url)))
const version = h.digest('hex')
for (const size of ['room', 'day', 'dark']) {
  for (const mode of size === 'room' ? ['single'] : ['base', 'single']) {
    const cases = plan(size, lock.parameters, seeds)
    const header = { version, monitorLabels, size, mode, cases }
    const path = new URL(size + '-' + mode + '.json', folder)
    let rows = []
    try {
      const { rows: old, ...meta } = JSON.parse(await readFile(path))
      assert.deepEqual(meta, header)
      rows = old
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
    for (const q of cases.slice(rows.length)) {
      const row = measure(q, (w, params) => {
        install(w, params)
        if (mode !== 'base') removeDirect(w)
      })
      assert.ok(row.error < 1e-5)
      rows.push(row)
      await writeFile(path.pathname + '.part', JSON.stringify({ ...header, rows }) + '\n')
      await rename(path.pathname + '.part', path)
      console.log(
        size,
        mode,
        rows.length,
        q.seed,
        q.gust,
        row.started,
        row.landed,
        row.resolved,
        row.maxImpact,
        row.peakKiB,
      )
    }
  }
}
