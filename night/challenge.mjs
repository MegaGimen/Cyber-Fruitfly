// Secondary tests at selected problem intervals. The optional directory
// must contain the experimenter's own trusted, local V8 checkpoint files.
// The default path reconstructs the historical state from time zero.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { revision, resume, freeze } from '../habitat/checkpoint.mjs'
import { advance, environment, sample } from '../habitat/daily.mjs'
import { opponent } from './model/opponent.mjs'
import { signature } from './validation.mjs'
import locked from './freeze.json' with { type: 'json' }
import original from '../results/cohort/frozen.json' with { type: 'json' }
const home = fileURLToPath(new URL('../results/cohort/', import.meta.url))
const file = new URL('../results/night/' + locked.tag + '/matched.json', import.meta.url)
const tests = [
  ['1-03-normal', 16],
  ['2-01-normal', 40],
  ['3-02-normal', 42],
]
const arms = ['historical', 'intact', 'noCoupling', 'light']
const meta = { revision, tag: locked.tag, tests, arms, seconds: 300 }
assert.equal(revision, original.revision)
assert.deepEqual(locked.hashes, await signature())
const r = (x) => +x.toFixed(6)
const snap = (w) => JSON.parse(JSON.stringify(sample(w)))
async function prepare(id, hour) {
  const d = JSON.parse(await readFile(join(process.env.CYBER_COHORT_SOURCE ?? home, id + '.json')))
  assert.equal(d.id, id)
  assert.equal(d.revision, revision)
  assert.deepEqual(d.cfg, original.cases.find((v) => v.id === id).cfg)
  const index = 12 * hour
  assert.ok(d.trace[index + 1])
  const start = hour * 3600000
  let bytes
  if (process.env.CYBER_NIGHT_STATES) {
    bytes = await readFile(join(process.env.CYBER_NIGHT_STATES, id + '.' + start + '.v8.gz'))
  } else {
    const before = new Habitat(d.cfg)
    advance(before, hour * 3600, (s) =>
      assert.deepEqual(JSON.parse(JSON.stringify(s)), d.trace[Math.round(s.second / 300)]),
    )
    bytes = freeze(before)
  }
  return { bytes, start, d, index }
}
function run({ bytes, start, d, index }, arm) {
  const w = resume(bytes, d.cfg)
  assert.equal(w.ms, start)
  assert.deepEqual(snap(w), d.trace[index])
  assert.equal(w.light, 0)
  if (arm === 'noCoupling') {
    w.cut.windExcitation = true
    w.dark.windExcitation = true
  }
  if (arm !== 'historical') opponent(w, locked.params)
  const a = w.flies[0],
    t = a.thorax
  const cpu = process.cpuUsage(),
    begin = performance.now()
  const at = t.air.total,
    before = t.landed
  assert.ok(!t.activeFlight && at === before)
  let starts = at,
    landed = before,
    awake = 0,
    wing = 0,
    ceil = 0,
    contact = 0,
    dark = 0,
    interval = 0
  const events = [],
    readings = []
  while (w.ms < start + 300000) {
    const until = environment(w, start + 300000)
    if (arm === 'light') w.light = 1
    const dt = w.stepUntil(until)
    if (!w.light) dark += dt
    if (a.sleep.wake > 0.5) awake += dt
    if (t.air.airborne) wing += dt
    if (a.z > w.limits.z - 0.25) ceil += dt
    if (a.mech.strike) contact += dt
    if (t.air.total > starts) {
      assert.equal(t.air.total, starts + 1)
      events.push(t.activeFlight ?? t.events.at(-1))
      starts++
    }
    if (t.landed > landed) {
      assert.equal(t.landed, landed + 1)
      assert.equal(events.at(-1).touch, w.t)
      landed++
    }
    if (w.ms >= start + interval * 1000) {
      readings.push(
        [
          w.t,
          a.x,
          a.y,
          a.z,
          a.vz,
          a.body.stroke,
          a.sleep.wake,
          a.e,
          a.thermal.water,
          t.air.total,
          t.landed,
          t.legsOut,
          t.resolved,
        ].map(r),
      )
      interval++
    }
  }
  if (arm === 'historical') assert.deepEqual(snap(w), d.trace[index + 1])
  assert.equal(events.length, t.air.total - at)
  assert.equal(dark, arm === 'light' ? 0 : 300000)
  const load = process.cpuUsage(cpu)
  const out = {
    id: d.id,
    start,
    arm,
    awake,
    wing,
    ceil,
    contact,
    dark,
    events,
    readings,
    first: d.trace[index],
    last: snap(w),
    error: w.maxError,
    cpu: (load.user + load.system) * 1e-6,
    wall: (performance.now() - begin) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  }
  const hits = events.filter((e) => e.touch !== null)
  console.log(
    d.id,
    arm,
    events.length,
    hits.length,
    hits.filter((e) => e.extension && e.slowing).length,
    hits.filter((e) => e.touch - e.start < 0.100001).length,
    r(Math.max(0, ...hits.map((e) => e.impact))),
    out.cpu,
  )
  return out
}
const rows = []
if (process.argv.includes('--resume')) {
  try {
    const { rows: saved, ...header } = JSON.parse(await readFile(file))
    assert.deepEqual(header, meta)
    rows.push(...saved)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const [id, hour] of tests) {
  const rest = arms.filter((a) => !rows.some((v) => v.id === id && v.arm === a))
  if (!rest.length) continue
  const state = await prepare(id, hour)
  for (const arm of rest) {
    rows.push(run(state, arm))
    await writeFile(file.pathname + '.part', JSON.stringify({ ...meta, rows }) + '\n')
    await rename(file.pathname + '.part', file)
  }
}
