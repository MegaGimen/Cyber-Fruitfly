// Keep the complete native trial (30 s) for provenance. Only the first
// 6.4 s clip is eligible for the registered development comparison.
import { mount, conditions } from './adaptation.mjs'
import { source as previous, one, choose, save, state } from '../aperture/trials.mjs'
import { settings, columns } from '../motion/life.mjs'
import { known, channels } from '../steering/trial.mjs'
import { reference } from '../steering/field.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import assert from 'node:assert/strict'
const dest = new URL('../results/life/retinal/', import.meta.url)
export const arms = ['prior', 'silent', 'intact', ...Object.keys(conditions)]
export async function source() {
  const h = createHash('sha256').update(await previous())
  for (const k of ['PLAN.md', 'adaptation.mjs', 'trials.mjs', '../results/world/contrast-reference.json'])
    h.update(k).update(await readFile(new URL(k, import.meta.url)))
  return h.digest('hex')
}
export function experiment(q) {
  const readings = []
  const row = one(q, (w, q) => {
    if (!conditions[q.arm]) return choose(w, q)
    mount(w, q.arm)
    const next = w.stepUntil.bind(w)
    let at = 0
    w.stepUntil = (end) => {
      const dt = next(end)
      if (w.ms >= at) {
        const c = w.flies[0].brain.channels
        readings.push([w.ms, +c.facet.level.toFixed(8)])
        at += 50
      }
      return dt
    }
  })
  if (conditions[q.arm]) {
    assert.equal(readings.length, row.points.length)
    assert.equal(readings[0][1], 0)
    assert.ok(readings.every((t, j) => t[0] === row.points[j][0] && Number.isFinite(t[1]) && t[1] >= 0))
  }
  return { ...row, readings }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(dest, { recursive: true })
  assert.deepEqual(lock, await seal())
  const meta = {
    source: await source(),
    model: lock.tag,
    settings,
    columns,
    channels,
    state,
    reference,
    conditions,
  }
  for (const seed of known)
    for (const side of [1, -1]) {
      const path = new URL(seed + (side > 0 ? '-L' : '-R') + '.json', dest)
      const cases = ['high', 'wide'].flatMap((form) => arms.map((arm) => ({ seed, side, form, arm })))
      await save(path, { ...meta, cases }, experiment)
    }
}
