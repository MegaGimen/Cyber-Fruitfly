import '../unified/native_node.mjs'
import { Observation } from './room.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import ref from '../results/integrated/initial.json' with { type: 'json' }
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const path = new URL('../results/integrated/controls.json', import.meta.url)
const check = process.argv.includes('--check')
const saved = check ? JSON.parse(readFileSync(path)) : []
const tests = [
  ...['screen', 'screenMirror', 'screenPair'].map((key) => [key, ['LPLC1', 'LC16', 'both']]),
  ...['dropHalf', 'fruit'].map((key) => [key, ['spikes']]),
  ...['dropWater', 'pool'].map((key) => [key, ['footWater']]),
]
function run(key, mode, baseline) {
  const h = new Observation(key),
    w = h.w,
    a = w.flies[0],
    ledger = new IntakeLedger(w)
  const sample = ref.find((r) => r.key === key)
  const hash = createHash('sha256')
  // Only the test harness can disconnect a pathway. Keep other individuals intact.
  const v = a.integration.vision
  if (['LPLC1', 'LC16', 'both'].includes(mode)) {
    const read = v.read.bind(v)
    v.read = (eye, angle, dt, cut) =>
      read(eye, angle, dt, { ...cut, LPLC1: mode !== 'LC16', LC16: mode !== 'LPLC1' })
  }
  if (mode === 'spikes') {
    const raw = a.palate.sample.bind(a.palate)
    a.palate.sample = (...args) => {
      raw(...args)
      a.brain.rawMN9 = a.integration.initialTaste
    }
  }
  if (mode === 'footWater') {
    const raw = a.brain.water.sample.bind(a.brain.water)
    a.brain.water.sample = (s, cut) => raw(s, { ...cut, tarsus: true })
  }
  const trace = [],
    q = {
      key,
      mode,
      hit: null,
      firstDifference: null,
      firstSip: null,
      maxBrake: 0,
      maxReverse: 0,
      maxDifference: 0,
    }
  for (let j = 0; j < sample.ticks; j++) {
    h.next()
    ledger.tick(w)
    hash.update(JSON.stringify(h.frame))
    trace.push([a.x, a.y])
    if (a.mech.wallHits) q.hit ??= w.ms
    if (a.stats.foodNL + a.stats.waterNL > 0) q.firstSip ??= w.ms
    if (baseline) {
      const d = Math.hypot(a.x - baseline[j][0], a.y - baseline[j][1])
      if (d >= 0.25) q.firstDifference ??= w.ms
      q.maxDifference = Math.max(d, q.maxDifference)
    }
    q.maxBrake = Math.max(q.maxBrake, v.slowing)
    q.maxReverse = Math.max(q.maxReverse, v.observation)
  }
  q.frames = hash.digest('hex')
  if (['intact', 'restore'].includes(mode)) assert.equal(q.frames, sample.frames)
  if (['LPLC1', 'both'].includes(mode)) assert.equal(q.maxBrake, 0)
  if (['LC16', 'both'].includes(mode)) assert.equal(q.maxReverse, 0)
  Object.assign(q, {
    hits: a.mech.wallHits,
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    error: ledger.finish().maxError,
  })
  return { q, trace }
}
let n = 0
for (const [key, modes] of tests) {
  let baseline
  for (const mode of ['intact', ...modes, 'restore']) {
    const { q, trace } = run(key, mode, baseline)
    baseline ??= trace
    if (check) assert.deepEqual(q, saved[n])
    else saved.push(q)
    console.log(++n, key, mode, q.firstDifference, q.hit, q.food, q.water)
    globalThis.gc?.()
  }
}
assert.equal(n, 27)
assert.equal(n, saved.length)
if (!check) writeFileSync(path, JSON.stringify(saved, null, 2) + '\n')
