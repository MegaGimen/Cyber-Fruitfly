// 60 s solitary contact and intake. Preserve amounts, including delayed swallowing.
import { Community } from '../unified/world.mjs'
import { CompoundRoom, OpticRoom } from './room.mjs'
import { ElevationRoom } from './elevation.mjs'
import { setup } from '../unified/scenes.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const out = new URL('../results/unified/radial/drink.json', import.meta.url).pathname
const partial = process.env.CYBER_DISK_PROGRESS ?? out + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(partial))
    : []
const plan = [4119, 105821, 271723, 891211].flatMap((seed) =>
  ['prior', 'compound', 'oldExpansion', 'LC4', 'LPLC2', 'launchOnly', 'elevation'].map((arm) => ({
    seed,
    arm,
  })),
)
const r = (x) => +x.toFixed(8)
function sample({ seed, arm }) {
  const cfg = setup('thirst')
  cfg.flies = cfg.flies.slice(0, 1)
  cfg.seed = seed
  const w =
    arm === 'prior'
      ? new Community(cfg)
      : arm === 'elevation'
        ? new ElevationRoom(cfg)
        : arm === 'launchOnly'
          ? new OpticRoom(cfg, { oldExpansion: true, oldReceptors: true })
          : arm === 'oldExpansion'
            ? new OpticRoom(cfg, { oldExpansion: true, oldLaunch: true })
            : new CompoundRoom(cfg)
  if (['LC4', 'LPLC2'].includes(arm)) w.cut[arm] = true
  const [a] = w.flies,
    b = a.brain,
    t = a.thorax
  const intervals = [],
    events = [],
    first = {},
    history = []
  let feet = 0,
    lips = 0,
    active = 0,
    late = 0,
    drinking = 0,
    stopped = 0,
    travel = 0
  let last = null
  while (w.ms < 60000) {
    const before = a.stats.waterNL,
      x = a.x,
      y = a.y
    w.step()
    const s = a.stimulus
    const lip = Math.max(...s.waterLips) > 0,
      foot = s.waterFoot > 0
    const pumping = b.mouth.pump > 0.2,
      delta = a.stats.waterNL - before
    const v = Math.hypot(a.x - x, a.y - y) / 0.01
    travel += v * 0.01
    const hit = (name, yes) => {
      if (yes) first[name] ??= w.ms
    }
    hit('foot', foot)
    hit('lip', lip)
    hit('pump', pumping && lip)
    hit('drink', delta > 0)
    hit('flight', t.air.total)
    if (foot) feet++
    if (lip) {
      lips++
      if (pumping) active++
      if (v < 1) stopped++
      if (!last) {
        last = {
          ms: w.ms,
          n: 0,
          pump: 0,
          drink: 0,
          speed: 0,
          brake: 0,
          alarm: 0,
          reverse: 0,
          thirst: s.thirst,
          from: [r(a.x), r(a.y)],
        }
        intervals.push(last)
      }
      last.n++
      last.pump += +pumping
      last.drink += delta
      last.speed += v
      last.brake += b.brake
      last.alarm += b.alarm
      last.reverse += a.drive.reverse
      last.to = [r(a.x), r(a.y)]
    } else {
      last = null
      late += delta
    }
    if (delta > 0) drinking++
    if (delta > 0 || lip) assert.ok(Number.isFinite(delta) && delta >= 0)
    if (w.ms % 100 === 0 && (((lip || foot) && w.ms % 500 === 0) || w.ms % 1000 === 0))
      events.push(
        [
          w.ms,
          a.x,
          a.y,
          a.z,
          a.yaw,
          s.thirst,
          s.waterFoot,
          +lip,
          b.mouth.pump,
          b.brake,
          b.alarm,
          b.advance,
          a.drive.reverse,
          a.stats.waterNL,
        ].map(r),
      )
    if (w.ms === 4500 || w.ms % 12000 === 0)
      history.push({
        ms: w.ms,
        x: r(a.x),
        y: r(a.y),
        z: r(a.z),
        drink: r(a.stats.waterNL),
        feet,
        lips,
        active,
      })
    assert.ok(w.maxError < 1e-5)
  }
  for (const q of intervals) {
    for (const k of ['speed', 'brake', 'alarm', 'reverse']) q[k] = r(q[k] / q.n)
    q.drink = r(q.drink)
    q.thirst = r(q.thirst)
    assert.ok(Number.isFinite(q.reverse))
  }
  const drink = r(a.stats.waterNL)
  assert.ok(Math.abs(late + intervals.reduce((a, b) => a + b.drink, 0) - drink) < 1e-5)
  return {
    seed,
    arm,
    first,
    feet,
    lips,
    active,
    drinking,
    stopped,
    drink,
    late: r(late),
    alive: a.alive,
    flights: t.air.total,
    travel: r(travel),
    intervals,
    history,
    events,
  }
}
function save(path) {
  writeFileSync(path + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(path + '.tmp', path)
}
for (const [i, p] of plan.entries()) {
  if (!rows[i]) {
    assert.ok(!check)
    rows.push(sample(p))
    save(partial)
  }
  const v = rows[i]
  assert.deepEqual({ seed: v.seed, arm: v.arm }, p)
  if (p.arm === 'oldExpansion')
    assert.deepEqual(
      { ...v, arm: 'prior' },
      rows.find((q) => q.seed === p.seed && q.arm === 'prior'),
    )
  if (check && (process.argv.includes('--all') || [1, 13].includes(i))) assert.deepEqual(sample(p), v)
  if (p.arm === 'prior' || p.arm === 'compound') {
    const base = new URL(
      '../results/unified/' + (p.arm === 'prior' ? 'contact' : 'radial') + '/resources.json',
      import.meta.url,
    )
    if (p.arm === 'prior' || check) {
      const gt = JSON.parse(readFileSync(base)).find((v) => v.id === 'thirstSolo' && v.seed === p.seed)
      for (const [j, h] of v.history.entries()) {
        const x = gt.history[j]
        for (const k of ['x', 'y', 'z', 'drink']) assert.equal(x.flies[0][k], h[k])
        assert.equal(x.tally.lip, h.lips)
        assert.equal(x.tally.foot, h.feet)
        assert.equal(x.tally.pump, h.active)
      }
    }
  }
  console.log(
    i,
    v.seed,
    v.arm,
    v.first.drink,
    v.feet,
    v.lips,
    v.active,
    v.stopped,
    v.drink,
    v.late,
    v.intervals.length,
  )
}
assert.equal(rows.length, plan.length)
if (!check) save(out)
