// Equal illumination, pressure model, hunger and antenna positions.
// The only new provider is the air sampled in the physical world.
import { readFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { Field, installFlow } from './field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { reference } from '../steering/field.mjs'
import { known, channels } from '../steering/trial.mjs'
import { columns, settings } from '../motion/life.mjs'
import { source as parent, choose, one, save, state } from '../aperture/trials.mjs'
const root = new URL('../results/life/ventilation/', import.meta.url)
const round = (x) => +x.toFixed(7) || 0
const hashes = {}
export const arms = ['originalAir', 'odor', 'intact', 'occluded', 'silent', 'deafferent', 'prior']
export const fields = 'ms bodyX bodyY leftX leftY cL rightX rightY cR'.split(' ')
export async function source() {
  const h = createHash('sha256').update(await parent())
  for (const k of ['PLAN.md', 'solver.cc', 'field.mjs', 'trials.mjs'])
    h.update(k).update(await readFile(new URL(k, import.meta.url)))
  for (const k of ['high', 'wide', 'empty']) {
    const v = JSON.parse(await readFile(new URL(k + '.json', root)))
    hashes[k] = v.field
    h.update(k).update(v.field)
  }
  return h.digest('hex')
}
const cache = new Map()
export function lookup(q, coarse = false) {
  const k = [q.form, q.side, coarse].join('/')
  if (!cache.has(k)) cache.set(k, new Field(q.form, q.side, coarse))
  return cache.get(k)
}
export function bind(w, q, record, run = choose, coarse = false) {
  run(w, q)
  if (q.arm === 'originalAir') return w
  const grid = lookup(q, coarse)
  const { left, right, body } = installFlow(w, grid, q.arm !== 'odor')
  const next = w.stepUntil.bind(w)
  let storeAt = 0
  w.stepUntil = (end) => {
    const dt = next(end)
    if (w.ms >= storeAt) {
      record.push([w.ms, body[0], body[1], ...left, ...right].map(round))
      storeAt += 50
    }
    return dt
  }
  return w
}
export function experiment(q) {
  const samples = []
  const row = one(q, (w) => bind(w, q, samples))
  if (q.arm !== 'originalAir') {
    assert.equal(samples.length, row.points.length)
    for (let j = 0; j < samples.length; j++) {
      const t = samples[j],
        p = row.points[j]
      assert.equal(t[0], p[0])
      for (let i = 0; i < 2; i++) {
        const c = t[5 + 3 * i]
        assert.ok(Math.abs(p[13 + i] - (2.5 * c) / (1 + 1.5 * c)) < 1e-6)
      }
    }
  }
  return { ...row, samples }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(root, { recursive: true })
  assert.deepEqual(lock, await seal())
  const meta = {
    source: await source(),
    hashes,
    model: lock.tag,
    settings,
    columns,
    reference,
    channels,
    state,
    fields,
  }
  for (const seed of known)
    for (const side of [1, -1]) {
      const cases = []
      for (const form of ['high', 'wide']) for (const arm of arms) cases.push({ seed, side, form, arm })
      for (const arm of ['absent', 'maskedAbsent']) cases.push({ seed, side, form: 'empty', arm })
      await save(
        new URL(seed + (side > 0 ? '-L' : '-R') + '.json', root),
        { ...meta, seed, side, cases },
        experiment,
      )
    }
}
