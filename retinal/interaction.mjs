// Cross the same four temporal kernels with the already audited steady
// air fields. Equality tests on the receptor inputs are independent of scores.
import { mkdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { reference } from '../steering/field.mjs'
import { settings, columns } from '../motion/life.mjs'
import { known, channels } from '../steering/trial.mjs'
import { source as airSource, fields, bind } from '../ventilation/trials.mjs'
import { source as visualSource } from './trials.mjs'
import { mount, conditions } from './adaptation.mjs'
import { save, one, state } from '../aperture/trials.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { seal } from '../wake/validate.mjs'
import assert from 'node:assert/strict'
const dest = new URL('../results/life/combined/', import.meta.url)
const source = createHash('sha256')
  .update(await airSource())
  .update(await visualSource())
for (const key of ['INTERACTION.md', 'interaction.mjs'])
  source.update(await readFile(new URL(key, import.meta.url)))
const meta = {
  source: source.digest('hex'),
  columns,
  fields,
  reference,
  channels,
  state,
  settings,
  model: lock.tag,
  conditions,
}
function trial(q) {
  const samples = []
  const result = one(q, (w) => bind(w, q, samples, (w, q) => mount(w, q.arm)))
  assert.equal(samples.length, result.points.length)
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i],
      p = result.points[i]
    assert.equal(p[0], s[0])
    for (let j = 0; j < 2; j++) {
      const x = s[5 + j * 3]
      assert.ok(Math.abs(p[13 + j] - (2.5 * x) / (1 + 1.5 * x)) < 1e-6)
    }
  }
  return { ...result, samples }
}
await mkdir(dest, { recursive: true })
assert.deepEqual(await seal(), lock)
for (const seed of known)
  for (const side of [1, -1]) {
    const cases = ['high', 'wide'].flatMap((form) =>
      Object.keys(conditions).map((arm) => ({ seed, side, form, arm })),
    )
    await save(
      new URL(seed + (side === 1 ? '-L' : '-R') + '.json', dest),
      { ...meta, seed, side, cases },
      trial,
    )
  }
