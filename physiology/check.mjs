import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import g from './sleep.json' with { type: 'json' }
import p from '../motor/thoracic-groom.json' with { type: 'json' }
import compass from '../motor/compass.json' with { type: 'json' }
import { vitalState, stress, comaSeconds, repairPerSecond, fatalWater } from './vital.mjs'
import { SleepCircuit, daytime } from './sleep.mjs'
const data = async (name) =>
  JSON.parse(await readFile(new URL('../results/life/' + name + '.json', import.meta.url)))
const { tests: t, runs, pulses } = await data('sleep')
assert.deepEqual(g.groups.epg, compass.groups.epg)
assert.equal(g.groups.er5.length, 21)
const count = (x) => x.filter((_, i) => i % 3 === 2).reduce((x, y) => x + y)
assert.equal(count(g.edges['er5>epg']), 3222)
assert.equal(count(p.edges['notum>mgt']), 303)
assert.equal(count(p.edges['inh>mgt']), 86)
assert.ok(t.shiftLag === 6 && t.shiftAfter5Days === 5 && t.noLightLag === 0 && t.darkLag === 0)
assert.ok(t.deprivationLoss > 8 && t.recovery > 0 && t.noTouchLoss === 0)
assert.ok(t.recoveryIntact > t.recoveryNoER5 && t.recoveryIntact > t.recoveryNoRing)
assert.ok(t.lkCutHours > t.hungerHours && Math.abs(t.fineHours - t.hours) < 0.25)
assert.ok(
  pulses[0].latency === null && pulses[1].latency === null && pulses[2].latency < 5 && pulses[2].latency > 0,
)
assert.ok(pulses[4].quiet === 0 && pulses[5].quiet === 0)
for (const x of runs)
  for (const d of x.days) {
    assert.ok(Math.abs(d.hours.reduce((a, b) => a + b, 0) / 3600 - d.quiet) < 1e-8)
    assert.ok(d.hours.every((v) => v >= 0 && v <= 3600))
  }
const {
  rows: [still, wake, cut, morning],
} = await data('sleep-body')
assert.ok(
  still.start.seconds > 300 &&
    still.travel < 0.1 &&
    wake.travel > 1 &&
    cut.travel < 0.1 &&
    morning.travel > 1,
)
assert.ok(still.wakeAtEnd < 0.1 && wake.wakeAtEnd > 0.8 && cut.wakeAtEnd < 0.1 && morning.wakeAtEnd > 0.8)
const { rows: loss, heatRows, failures } = await data('stress')
assert.deepEqual(
  loss.map((x) => x.death),
  ['water', null, 'water', null],
)
assert.ok(
  loss[1].minCapacity < 0.5 && loss[1].capacity === 1 && loss[3].minCapacity < 0.5 && loss[3].capacity === 1,
)
assert.ok(
  heatRows[0].first && heatRows[0].capacity === 1 && !heatRows[0].cause && heatRows[1].cause === 'heat',
)
assert.deepEqual(
  failures.map((x) => x.kind),
  ['water', 'heat', 'energy'],
)
assert.ok(failures.every((x) => x.after === 0))
assert.ok(comaSeconds(37) > comaSeconds(39) && repairPerSecond(22) > repairPerSecond(30))
assert.equal(stress(vitalState(), 'F', 25, fatalWater, 1, 0.01, 0), 'water')
const v = vitalState()
assert.equal(stress(v, 'M', 25, 0.94, 0, 0.01, 0), 'energy')
assert.equal(stress(v, 'M', 25, 0.94, 1, 1, 2), 'energy')
const sleep = new SleepCircuit()
for (let t = 0; t < 86400 * 2; t += 30) sleep.step(30, { light: daytime(t) })
assert.ok(sleep.pressure > 0 && sleep.pressure < 1)
const { rows } = await data('grooming')
assert.equal(rows.length, 33)
for (const seed of [61317, 81951, 17743]) {
  const batch = rows.filter((r) => r.seed === seed)
  const [head, left, right, mixed, blank, cutL, cutR, noWipe, short, stim, block] = batch
  assert.equal(batch.length, 11)
  assert.ok(head.headWipes > 0 && head.end[0] < 0.95 && head.trace.at(-1)[4] > head.trace[0][4])
  assert.ok(left.end[1] < 0.95 && left.first[2] === null && right.end[2] < 0.95 && right.first[1] === null)
  assert.ok(mixed.first[0] < mixed.first[1] && mixed.first[0] < mixed.first[2])
  assert.ok(mixed.end.every((d, i) => d < mixed.initial[i]))
  assert.ok(blank.first.every((x) => x === null))
  assert.equal(cutL.end[1], 0.95)
  assert.equal(cutR.end[2], 0.95)
  assert.ok(noWipe.end.every((x, i) => x >= noWipe.initial[i]))
  assert.equal(short.end[2], 0.95)
  const [before, during, after] = stim.intervals.map((v) => v[1])
  assert.ok(before > during && after > during && block.intervals[1][1] > during)
  assert.ok(stim.intervals[2][2] > 0)
}
console.log('Clock, arousal, sleep loss, distress and regional cleaning controls passed')
