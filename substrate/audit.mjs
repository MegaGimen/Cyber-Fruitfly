import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import original from '../night/freeze.json' with { type: 'json' }
const sha = (b) => createHash('sha256').update(b).digest('hex')
const code = sha(await readFile(new URL('../night/extended.mjs', import.meta.url)))
const h = createHash('sha256')
for (const k of ['PLAN.md', 'audit.mjs', '../night/extended.mjs', '../wake/registration.json'])
  h.update(await readFile(new URL(k, import.meta.url)))
const version = h.digest('hex')
assert.deepEqual(await seal(), lock)
const path = new URL('../results/night/substrate.json', import.meta.url)
let rows = []
if (process.argv.includes('--resume'))
  try {
    const prior = JSON.parse(await readFile(path))
    assert.equal(prior.version, version)
    rows = prior.rows
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
const accounts = ['basal', 'walking', 'stroke', 'lipidUsed', 'glycogenUsed', 'glucoseUsed']
const vector = (r) => accounts.map((k) => r[k])
const copy = (x) => JSON.parse(JSON.stringify(x))
const dir = process.env.CYBER_FLIGHT_STATES
let index = 0
for (const spec of original.crossing) {
  const tag = sha(JSON.stringify([lock.tag, lock.hashes, lock.parameters, code, spec]))
  const ref = JSON.parse(
    await readFile(new URL('../results/night/floor1/days/' + spec.id + '.json', import.meta.url)),
  )
  assert.equal(ref.hash, tag)
  const make = () => install(new Habitat(structuredClone(spec.cfg)), lock.parameters)
  let w
  for (const hour of spec.id === '1-12-normal' ? [16, 39, 40] : [16, 39]) {
    if (index++ < rows.length) continue
    const start = hour * 3600000,
      end = start + 300000
    if (dir) {
      const blob = await readFile(join(dir, spec.id + '.' + start + '.v8.gz'))
      w = restoreTree(blob, () => ({ w: make(), book: {} }), tag).w
    } else {
      w ??= make()
      while (w.ms < start && w.flies[0].alive) w.stepUntil(environment(w, start))
    }
    assert.equal(w.ms, start)
    const init = copy(sample(w))
    const a = w.flies[0],
      r = a.reserves
    const before = vector(r)
    let minimum = 0,
      surplus = 0,
      maxImbalance = 0,
      steps = 0,
      capacity = 1,
      wingTime = 0
    const readings = []
    while (w.ms < end && a.alive) {
      const base = r.basal,
        walk = r.walking,
        wing = r.stroke,
        fat = r.lipidUsed,
        glucose = r.glucoseUsed,
        gly = r.glycogenUsed
      const ms = w.stepUntil(environment(w, end))
      const fromCarb = r.glucoseUsed - glucose + (r.glycogenUsed - gly)
      const motor = r.stroke - wing,
        rest = r.basal - base + (r.walking - walk)
      minimum += Math.max(0, motor - fromCarb)
      surplus += Math.min(motor, r.lipidUsed - fat)
      maxImbalance = Math.max(maxImbalance, Math.abs(rest + motor - fromCarb - (r.lipidUsed - fat)))
      capacity = Math.min(capacity, a.vital.capacity)
      if (a.thorax.activeFlight) wingTime += ms
      steps++
      if (w.ms % 10000 === 0)
        readings.push([
          w.ms,
          r.sugar,
          r.glycogen,
          r.lipid,
          a.e,
          a.vital.capacity,
          a.thorax.air.total,
          minimum,
          surplus,
          ...vector(r),
        ])
    }
    const finish = copy(sample(w))
    for (const point of [init, finish])
      assert.deepEqual(
        point,
        ref.book.trace.find((v) => v.second === point.second),
      )
    assert.ok(maxImbalance < 1e-10 && w.maxError < 1e-5 && w.ms === end)
    rows.push({
      id: spec.id,
      hour,
      tag,
      init,
      finish,
      before,
      after: vector(r),
      capacity,
      wingTime,
      steps,
      minimum,
      surplus,
      maxImbalance,
      readings,
    })
    await writeFile(path.pathname + '.part', JSON.stringify({ version, accounts, rows }) + '\n')
    await rename(path.pathname + '.part', path)
    console.log(spec.id, hour, steps, minimum * 4.1, (r.stroke - before[2]) * 4.1, capacity)
  }
}
