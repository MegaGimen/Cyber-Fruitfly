// Continuous split-stream assay. Only the gas delivered to each antenna
// and the location of a finite sucrose-coated floor insert can be changed.
// The same animal can stop eating, turn either way or fly away throughout.
import { Habitat, target } from './world.mjs'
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
    memory: true,
    stepMs: 10,
    cut: { [arm]: true },
    food: [target(4000, 0, { r: 1500, units: 30, molarity: 0.7, aroma: 0 })],
    flies: [{ energy: 0.32, water: 0.94, x: -3, y: 0 }],
    limits: { x: 950, y: 950, z: 38 },
  }
  const w = new Habitat(cfg),
    a = w.flies[0],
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
const dev = process.argv.includes('--dev'),
  rows = []
const seeds = dev ? [516, 719] : [71643, 68562, 90231, 15512, 35443, 71032, 91691, 84062]
for (const seed of seeds) {
  for (const arm of ['intact', 'naive', 'frozen', 'random', 'omission', 'read']) {
    for (const first of [0, 1]) {
      const row = trial(seed, first, arm)
      rows.push(row)
      if (dev)
        console.log(
          seed,
          arm,
          first,
          ...row.phases.map((x) => +x.toFixed(2)),
          ...[...row.tests.map((x) => x.delta), ...row.tests.map((x) => x.turn)].map((x) => +x.toFixed(3)),
        )
    }
  }
  if (!dev) console.log(seed, rows.length)
}
for (const arm of new Set(rows.map((x) => x.arm))) {
  const subset = rows.filter((x) => x.arm === arm)
  console.log(
    arm,
    [0, 1, 2, 3]
      .map((i) =>
        [
          ...['delta', 'turn', 'steer'].map((k) => +mean(subset.map((x) => x.tests[i][k])).toFixed(3)),
          subset.filter((x) => x.tests[i].turn > 0).length,
        ].join('/'),
      )
      .join(' '),
  )
}
await writeFile(
  new URL('../results/habitat/conditioning' + (dev ? '-pilot' : '') + '.json', import.meta.url),
  JSON.stringify({ odors, seeds, rows }) + '\n',
)
