import { AdultRecord, configurations, fate, length } from '../observe/adult/engine.mjs'
import { Habitat } from '../habitat/world.mjs'
import { advance, sample } from '../habitat/daily.mjs'
import { revision } from '../habitat/checkpoint.mjs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const deep = process.argv.includes('--full')
const readFileJSON = async (name) =>
  JSON.parse(await readFile(new URL('../results/cohort/' + name + '.json', import.meta.url)))
const lock = await readFileJSON('frozen')
assert.equal(revision, fate)
assert.equal(configurations.length, 42)
assert.throws(() => new AdultRecord('unknown'))
function audit(x) {
  if (typeof x === 'number') assert.ok(Number.isFinite(x))
  if (x && typeof x === 'object') for (const v of Object.values(x)) audit(v)
}
for (const [id, duration] of [
  ['1-01-normal', 13],
  ['2-11-shared', 1],
  ['3-01-noFood', 1],
]) {
  const s = new AdultRecord(id)
  const w = new Habitat(structuredClone(lock.cases.find((k) => k.id === id).cfg))
  let liquid = 0,
    swallowed = 0
  const n = duration * 1000
  audit(s.read())
  while (s.w.ms < n) {
    assert.ok(s.advance())
    const f = s.view
    if (s.current % 50 === 0) audit(f)
    liquid += f.flies[0].draw
    swallowed += f.flies[0].sipFood + f.flies[0].sipWater
  }
  assert.ok(Math.abs(swallowed - s.view.flies[0].food - s.view.flies[0].water) < 1e-6)
  assert.ok(Math.abs(liquid - s.view.flies[0].taken) < 1e-6)
  advance(w, duration)
  assert.equal(w.ms, s.w.ms)
  assert.deepEqual(sample(w), sample(s.w))
  const end = s.read()
  const before = sample(s.w)
  s.seek(-1)
  assert.equal(s.current, s.first)
  assert.ok(s.end - s.first < length)
  while (s.current < s.end) s.advance()
  assert.deepEqual(s.read(), end)
  assert.deepEqual(before, sample(s.w))
  if (deep && id === '3-01-noFood') {
    const record = await readFileJSON(id)
    let firstDraw = null,
      firstSip = null,
      firstTouch = null,
      total = 0
    for (let k = 1; k <= 3; k++) {
      while (s.w.ms < 300000 * k) {
        s.advance()
        const a = s.live.flies[0]
        if (a.nerves[6]) firstTouch ??= s.w.ms
        if (a.draw > 1e-9) {
          assert.ok(a.nerves[6] > 0 && s.live.dt === 10)
          firstDraw ??= s.w.ms
        }
        if (a.sipWater > 1e-9) {
          assert.ok(a.water > 0)
          firstSip ??= s.w.ms
        }
        total += a.sipWater
      }
      assert.deepEqual(JSON.parse(JSON.stringify(sample(s.w))), record.trace[k])
    }
    assert.equal(s.end - s.first, length - 1)
    assert.ok(s.live.flies[0].water > 0)
    assert.ok(
      firstTouch <= firstDraw &&
        firstDraw <= firstSip &&
        firstSip === Math.round(record.state.flies[0].firstWater * 1000),
    )
    assert.ok(Math.abs(total - s.live.flies[0].water) < 1e-6)
    console.log({ firstTouch, firstDraw, firstSip, total })
  }
  console.log('Live view matched', id, s.end, s.w.ms, s.view.flies[0].water)
}
