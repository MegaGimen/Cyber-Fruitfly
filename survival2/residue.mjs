import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { manifest } from './trial.mjs'
const dir = new URL('../results/survival2/', import.meta.url)
const ref = JSON.parse(await readFile(new URL('3-10-normal.json', dir)))
assert.equal((await manifest()).revision, ref.revision)
const make = () => halfDirect(install(new Habitat(structuredClone(ref.cfg)), lock.parameters))
const start = 47 * 3600000,
  end = start + 600000
const temp = join(process.env.CYBER_V2_STORE ?? join(tmpdir(), 'cyber-v2'), ref.signature)
let w
try {
  w = restoreTree(await readFile(join(temp, start + '.v8.gz')), () => ({ w: make() }), ref.signature).w
} catch (e) {
  if (e.code !== 'ENOENT') throw e
  w = make()
  while (w.ms < start && w.flies[0].alive) w.stepUntil(environment(w, start))
}
const copy = (x) => JSON.parse(JSON.stringify(x))
const sampleAt = (ms) => ref.trace.find((q) => q.second === ms / 1000)
assert.deepEqual(copy(sample(w)), sampleAt(start))
const a = w.flies[0],
  f = w.food[1]
const before = copy(a.stats.intakeBySource)
const state = () => ({
  ms: w.ms,
  oral: a.digest.volume * 150,
  food: a.stats.foodNL,
  water: a.stats.waterNL,
  source: copy(a.stats.intakeBySource),
  contact: a.stimulus.lipTouch[0] + a.stimulus.lipTouch[1],
})
const history = [state()]
f.removed = (f.removed ?? 0) + f.amount
f.amount = 0
while (w.ms < start + 1000) {
  w.stepUntil(environment(w, end))
  const r = state()
  assert.deepEqual(r.source, before)
  assert.equal(r.contact, 0)
  assert.ok(Math.abs(r.oral + r.food + r.water - history[0].oral - history[0].food - history[0].water) < 1e-6)
  history.push(r)
}
assert.ok(history[0].oral > 0)
const d = JSON.parse(await readFile(new URL('edge.json', dir)))
const remove = d.rows.find((r) => r.arm === 'remove')
assert.ok(Math.abs(history.at(-1).food - remove.finish.flies[0].consumed) < 1e-6)
const text = JSON.stringify({ signature: ref.signature, history }) + '\n'
const dest = new URL('residue.json', dir)
if (process.argv.includes('--check')) assert.equal(await readFile(dest, 'utf8'), text)
else await writeFile(dest, text)
console.log(history[0].oral, history.at(-1).oral, history.at(-1).food - history[0].food)
