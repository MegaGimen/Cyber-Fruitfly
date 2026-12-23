// Continuous split-stream assay. Only the gas delivered to each antenna
// and the location of a finite sucrose-coated floor insert can be changed.
// The same animal can stop eating, turn either way or fly away throughout.
import { IntegratedRoom } from './room.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { receptor } from '../learning/memory.mjs'
import { odors } from '../learning/experience.mjs'
import { writeFile } from 'node:fs/promises'
const dm1 = odors.map((odor) => receptor(odor)[0])
const air = [
  [1, 0],
  [0, 1],
  [0, 0],
]
const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length
export function trial(seed, first, arm) {
  const cfg = {
    seed,
    food: [{ x: 4000, y: 0, r: 1500, units: 30, molarity: 0.7, aroma: 0 }],
    flies: [{ sex: 'M', energy: 0.32, water: 0.94, x: -3, y: 0, yaw: 0 }],
  }
  const w = new IntegratedRoom(cfg)
  if (arm === 'frozen') {
    w.cut.frozen = true
    w.dark.frozen = true
  }
  const a = w.flies[0],
    m = a.memory
  const side = seed & 1
  const r = { seed, arm, first, side, tests: [], phases: [], program: [] }
  let random = seed * 2137
  const pick = () => {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0
    return random >>> 31
  }
  const expose = (ms, l = 2, right = l, sugar = false) => {
    w.carrier = { left: air[l], right: air[right], dm1 }
    w.food[0].x = sugar ? 0 : 4000
    const end = w.ms + ms,
      pre = a.stats.foodNL
    let yaw = 0,
      steer = 0,
      reward = 0
    while (w.ms < end) {
      const dt = w.stepUntil(end) * 0.001
      yaw += a.turn * dt
      steer += a.brain.steer * dt
      reward += m.reward * dt
    }
    if (sugar) r.program.push([w.ms, l, a.stats.foodNL - pre, reward])
    return { yaw, steer, reward, volume: a.stats.foodNL - pre }
  }
  const test = (phase) => {
    const old = m.probe(first),
      other = m.probe(1 - first)
    const pair = []
    for (const flank of [side, 1 - side]) {
      expose(690)
      const l = flank ? 1 - first : first
      const t = expose(590, l, 1 - l)
      const polarity = flank ? -1 : 1
      pair.push({
        left: l,
        raw: t.yaw,
        turn: t.yaw * polarity,
        steer: t.steer * polarity,
        x: a.x,
        y: a.y,
        z: a.z,
      })
    }
    const turn = mean(pair.map((x) => x.turn)),
      steer = mean(pair.map((x) => x.steer))
    r.tests.push({ phase, ms: w.ms, old, other, delta: old - other, pair, turn, steer })
  }
  const train = (index, cycles) => {
    const before = a.stats.foodNL
    for (let k = 0; k < cycles; k++) {
      let paired = arm === 'random' ? pick() : index
      const reverse = !!(k % 2)
      for (const give of [reverse, !reverse]) {
        const l = give ? paired : 1 - paired
        expose(750)
        expose(1500, l, l, give && arm !== 'naive')
      }
    }
    r.phases.push(a.stats.foodNL - before)
  }
  test('pre')
  train(first, 2)
  test('acquisition')
  train(1 - first, 3)
  test('reversal')
  for (let k = 0; k < 4; k++) {
    expose(410)
    expose(1750, 1 - first)
    expose(410)
    expose(1750, first)
  }
  test('extinction')
  r.contacts = a.stats.contacts
  r.change = m.mb.changes()
  r.maxError = w.maxError
  r.steps = w.steps
  return r
}

const check = process.argv.includes('--check')
const file = new URL('../results/integrated/learning.json', import.meta.url)
const rows = []
for (const seed of [71643, 68562])
  for (const first of [0, 1])
    for (const arm of ['intact', 'frozen']) {
      const r = trial(seed, first, arm)
      assert.equal(r.steps, 5002)
      assert.ok(r.maxError < 1e-5)
      if (arm === 'frozen') assert.ok(r.change.every((t) => t.n === 0))
      rows.push(r)
      console.log(
        seed,
        first,
        arm,
        r.phases,
        r.change,
        r.tests.map((q) => q.turn),
      )
      globalThis.gc?.()
    }
if (check) assert.deepEqual(JSON.parse(JSON.stringify(rows)), JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(rows) + '\n')
