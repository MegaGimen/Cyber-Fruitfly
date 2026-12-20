import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { environment } from '../habitat/daily.mjs'
import { Habitat } from '../habitat/world.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import { audit } from '../sustained/matched.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import origin from '../night/freeze.json' with { type: 'json' }
import { connect, treatments } from './strong.mjs'
assert.deepEqual(await seal(), lock)
const folder = new URL('../results/night/', import.meta.url)
const h = createHash('sha256')
for (const name of ['STRONG.md', 'strong.mjs', 'strong_trials.mjs'])
  h.update(await readFile(new URL(name, import.meta.url)))
const version = h.digest('hex')
for (const key of process.argv.slice(2)) {
  assert.ok(['1', '2', 'day'].includes(key))
  const ref = JSON.parse(await readFile(new URL('descent-' + key + '.json', folder)))
  const spec = origin.crossing.find((v) => v.id === ref.id)
  const blob = await readFile(join(tmpdir(), 'cf21-descent-' + ref.tag + '.start'))
  const file = new URL('strong-' + key + '.json', folder)
  const records = []
  for (const arm of treatments) {
    const w = restoreTree(
      blob,
      () => install(new Habitat(structuredClone(spec.cfg)), lock.parameters),
      ref.tag,
    )
    const a = w.flies[0],
      f = a.brain.wings,
      t = a.thorax,
      e = t.activeFlight
    assert.ok(e && e.start === ref.actual.start && w.ms === ref.start)
    const state = connect(w, arm)
    const rows = []
    let others = 0,
      high = 0
    const end = ref.start + 20000
    while (w.ms < end) {
      const dt = w.stepUntil(environment(w, end))
      assert.ok(a.alive && w.maxError < 1e-5)
      if (arm === 'original' && w.ms <= ref.stop)
        assert.deepEqual(audit(w), ref.rows[(w.ms - ref.start) / 10].slice(0, 38))
      if (a.mech.strike) others += dt
      if (w.limits.z - a.z <= 4) high += dt
      const v = [
        w.ms,
        a.z,
        a.vz,
        a.mech.wingForce,
        t.flex,
        f.tonic,
        f.unloaded,
        state.afferent,
        state.current,
        +a.physical.support,
      ]
      if (e.touch === null || Math.round(e.touch * 1000) === w.ms || w.ms % 100 === 0) {
        assert.ok(v.every(Number.isFinite))
        rows.push(v.map((x) => +x.toFixed(7)))
      }
    }
    if (arm === 'original') assert.deepEqual(JSON.parse(JSON.stringify(e)), ref.actual)
    records.push({ arm, e, rows, others, high, error: w.maxError })
    console.log(key, arm, e.touch, e.impact, e.slowing, high)
  }
  await writeFile(file.pathname + '.part', JSON.stringify({ tag: ref.tag, version, records }) + '\n')
  await rename(file.pathname + '.part', file)
}
