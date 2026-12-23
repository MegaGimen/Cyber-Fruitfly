import '../unified/native_node.mjs'
import { Observation, IntegratedRoom } from './room.mjs'
import { prepare } from './scenes.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { develop } from '../unified/time.mjs'
const dest = new URL('../results/integrated/development.json', import.meta.url)
const w = new IntegratedRoom(prepare('lay'))
const female = w.flies[0]
assert.ok(female.reproductive.tract.uterus.fertilized)
while (!w.deposited && w.ms < 60000 && female.alive) w.step()
const result = { until: w.ms, laid: w.deposited, brood: structuredClone(w.brood), examples: [] }
function check(w) {
  const before = w.ms
  const animals = w.flies.slice()
  for (let i = 0; i < 100 && animals.length; i++) w.step()
  for (const a of animals) {
    assert.equal(a.integration.samples, 100)
    assert.equal(a.palate.primary.steps, 100)
    assert.ok(a.jaw && a.memory && a.thorax && a.optics)
  }
  return {
    before,
    after: w.ms,
    stages: w.brood.map((b) => b.stage),
    adults: animals.map((a) => [a.id, a.sex, a.integration.samples]),
  }
}
for (const key of ['deposited', 'orchardEgg', 'founders', 'nursery', 'brood']) {
  const h = new Observation(key)
  while (!h.frame.live && !h.frame.done && h.end < 1500) h.next()
  assert.ok(h.frame.live || h.frame.done)
  result.examples.push({ key, ...check(h.w) })
  globalThis.gc?.()
}
if (w.deposited) {
  const egg = w.brood[0]
  assert.equal(egg.stage, 0)
  const child = new IntegratedRoom({ ...prepare('lay'), flies: [], brood: [egg], initialMs: w.ms })
  assert.equal(child.brood[0].span, egg.span)
  while (!child.flies.length && child.brood[0].stage < 5) {
    const q = child.brood[0]
    const dt = Math.min(3600000, Math.max(1, Math.ceil((q.span - q.elapsed) * 1000)))
    child.ms += dt
    child.t = child.ms / 1000
    develop(child, dt / 1000)
  }
  result.examples.push({ key: 'separated', ...check(child) })
}
console.log(JSON.stringify(result))
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(JSON.stringify(result)), JSON.parse(readFileSync(dest)))
else writeFileSync(dest, JSON.stringify(result, null, 2) + '\n')
