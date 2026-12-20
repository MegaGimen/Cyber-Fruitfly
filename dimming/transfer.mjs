import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { install } from '../wake/field.mjs'
import { measure, plan, monitorLabels } from '../night/validation.mjs'
import { connect } from './strong.mjs'
const folder = new URL('../results/night/transfer/', import.meta.url)
await mkdir(folder, { recursive: true })
assert.deepEqual(await seal(), lock)
const seeds = Array.from({ length: 6 }, (_, i) =>
  createHash('sha256')
    .update('cyber-fruitfly/strong-1/' + (i + 1))
    .digest()
    .readUInt32BE(),
)
const h = createHash('sha256')
for (const key of ['TRANSFER.md', 'transfer.mjs', 'strong.mjs', '../wake/registration.json'])
  h.update(await readFile(new URL(key, import.meta.url)))
const version = h.digest('hex')
for (const size of ['large', 'small']) {
  for (const mode of ['base', 'both', 'day']) {
    const cases = plan(mode === 'day' ? 'day' : 'dark', lock.parameters, seeds)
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
        if (size === 'large') w.limits = { x: 152, y: 132, z: 138 }
        install(w, params)
        if (mode !== 'base') connect(w, 'both')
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
