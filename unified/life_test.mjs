import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { clockFor, offspring, advanceStage, hour, day } from './time.mjs'
import { Community } from './world.mjs'
import deaths from './longevity.json' with { type: 'json' }
const N = 50000
let seed = 718165
const rand = () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return (seed + 0.5) / 4294967296
}
const stats = (a) => {
  const mean = a.reduce((v, n) => v + n, 0) / a.length
  a.sort((x, y) => x - y)
  return {
    n: a.length,
    mean,
    sd: Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / a.length),
    quantiles: [0.05, 0.5, 0.95].map((q) => a[Math.floor(q * a.length)]),
  }
}
let hatched = 0,
  adults = 0
const times = Array.from({ length: 6 }, () => [])
for (let i = 0; i < N; i++) {
  const q = offspring({ x: 0, y: 0 }, rand)
  advanceStage(q, 30 * day, rand)
  assert.ok(q.stage >= 5 && q.stage !== 6)
  if (q.stage !== 7) hatched++
  if (q.stage === 5) adults++
  let t = 0
  for (const [k, e] of q.history.entries()) {
    assert.ok(e.age > t)
    times[k].push((e.age - t) / hour)
    t = e.age
  }
  if (q.stage === 5) times[5].push(t / day)
}
assert.ok(Math.abs(hatched / N - 0.9) < 0.008 && Math.abs(adults / N - 0.75) < 0.008)
const durations = times.map(stats)
for (const [i, m] of [21, 32.03, 27.53, 55.97, 102, 238.53 / 24].entries())
  assert.ok(Math.abs(durations[i].mean - m) < 0.14)
const lives = {}
for (const sex of ['F', 'M']) {
  const raw = deaths[sex].flatMap(([d, n]) => Array(n).fill(d))
  const observed = stats(raw),
    sample = stats(Array.from({ length: N }, () => clockFor(sex, 0, rand) / day))
  assert.ok(Math.abs(observed.mean - sample.mean) < 0.5)
  assert.equal(raw.length, sex === 'F' ? 4252 : 4097)
  for (let i = 0; i < 1000; i++) assert.ok(clockFor(sex, 4 * day, rand) > 4 * day)
  lives[sex] = { observed, sample }
}
const unfertilized = offspring({ x: 0, y: 1, fertilized: false }, rand)
advanceStage(unfertilized, 30 * day, rand)
assert.equal(unfertilized.stage, 6)
const closeToLimit = new Community({
  flies: [{ x: 0, y: 0, sex: 'F', age: 100 * day - 0.05, water: 0.94, energy: 0.72 }],
})
for (let i = 0; i < 10; i++) closeToLimit.step()
assert.equal(closeToLimit.flies[0].vital.cause, 'age')
const hungry = new Community({ flies: [{ x: 0, y: 0, sex: 'M', energy: 0 }] })
hungry.step()
assert.equal(hungry.flies[0].vital.cause, 'energy')
const data = { N, hatched, adults, durations, lives }
const file = new URL('../results/unified/life.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(await readFile(file)), data)
else await writeFile(file, JSON.stringify(data, null, 2) + '\n')
console.log(
  hatched,
  adults,
  durations.map((v) => v.mean),
  lives.M.observed.mean,
  lives.F.observed.mean,
)
