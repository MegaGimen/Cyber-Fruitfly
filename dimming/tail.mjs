import assert from 'node:assert/strict'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { install } from '../wake/field.mjs'
import { connect } from './strong.mjs'
import { measure } from '../night/validation.mjs'
assert.deepEqual(await seal(), lock)
const folder = new URL('../results/night/warm/', import.meta.url)
const digest = createHash('sha256')
for (const f of ['TAIL.md', 'tail.mjs', 'strong.mjs'])
  digest.update(await readFile(new URL(f, import.meta.url)))
const version = digest.digest('hex')
for (const mode of ['base', 'noRoot', 'both']) {
  const path = new URL('tail-' + mode + '.json', folder)
  const d = JSON.parse(await readFile(new URL('28.3-' + mode + '.json', folder)))
  assert.equal(d.rows.length, 12)
  const header = { mode, version, original: d.version }
  let rows = []
  try {
    const { rows: saved, ...meta } = JSON.parse(await readFile(path))
    assert.deepEqual(meta, header)
    rows = saved
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  for (let i = rows.length; i < 12; i++) {
    const q = d.cases[i],
      prior = d.rows[i]
    const t = measure({ ...q, seconds: 210 }, (w, p) => {
      w.limits = { x: 152, y: 132, z: 138 }
      install(w, p)
      if (mode !== 'base') connect(w, mode)
      const step = w.stepUntil.bind(w)
      w.stepUntil = (end) => step(w.ms < 150000 ? Math.min(end, 150000) : end)
    })
    assert.deepEqual(t.trace.slice(0, prior.trace.length), prior.trace)
    for (const [j, e] of prior.events.entries()) {
      assert.equal(e.start, t.events[j].start)
      if (e.touch !== null) assert.deepEqual(t.events[j], e)
    }
    const { trace, ...rest } = t
    rows.push({ ...rest, tail: trace.slice(prior.trace.length) })
    await writeFile(path.pathname + '.part', JSON.stringify({ ...header, rows }) + '\n')
    await rename(path.pathname + '.part', path)
    console.log(
      mode,
      i + 1,
      prior.started,
      prior.landed,
      t.events[prior.started - 1]?.touch,
      t.landed,
      t.started,
    )
  }
}
