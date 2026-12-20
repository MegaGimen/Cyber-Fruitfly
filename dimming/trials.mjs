import { build, step, tag } from '../sustained/matched.mjs'
import { modify } from './gain.mjs'
import { environment, sample } from '../habitat/daily.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
const file = new URL('../results/night/saturation.json', import.meta.url)
const copy = (x) => JSON.parse(JSON.stringify(x))
const experiment = JSON.parse(
  await readFile(new URL('../results/night/floor1/days/1-12-normal.json', import.meta.url)),
)
assert.equal(experiment.hash, tag)
assert.deepEqual(await seal(), lock)
const trace = experiment.book.trace
const treatments = {
  original: null,
  unit: 0,
  quarter: 0.25,
  half: 0.5,
  three: 0.75,
  full: 1,
  light: null,
  blank: null,
  noCompass: null,
  noWalls: null,
}
const hashes = createHash('sha256').update(tag)
for (const key of ['PLAN.md', 'gain.mjs', 'trials.mjs'])
  hashes.update(await readFile(new URL(key, import.meta.url)))
const meta = {
  hash: hashes.digest('hex'),
  treatments,
  tag,
  seconds: 300,
  hours: [39, 16],
  columns:
    'ms energy water active starts landings odor OA evidence drive wake feeding hydration support'.split(' '),
}
let rows = []
if (process.argv.includes('--resume')) {
  try {
    const { rows: prior, ...rest } = JSON.parse(await readFile(file))
    assert.deepEqual(rest, meta)
    rows = prior
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
async function checkpoint(ms) {
  let w
  if (process.env.CYBER_FLIGHT_STATES) {
    const path = join(process.env.CYBER_FLIGHT_STATES, '1-12-normal.' + ms + '.v8.gz')
    w = restoreTree(await readFile(path), () => ({ w: build(), book: {} }), tag).w
  } else {
    w = build()
    while (w.ms < ms) step(w, ms)
  }
  assert.equal(w.ms, ms)
  assert.deepEqual(copy(sample(w)), trace[ms / 300000])
  return saveTree(w, tag)
}
function run(bytes, arm, hour) {
  const w = restoreTree(bytes, build, tag)
  const initial = copy(sample(w))
  const a = w.flies[0],
    t = a.thorax,
    f = a.brain.environment.flight
  assert.equal(f.dimGain, 0.5)
  modify(w, treatments[arm])
  const lit = ['light', 'blank', 'noCompass', 'noWalls'].includes(arm)
  if (arm === 'noCompass') w.cut.compassVision = true
  if (arm === 'blank') w.cut.blind = true
  if (arm === 'noWalls') {
    const feedback = t.feedback.bind(t)
    t.feedback = (fly, s, cut) => {
      s.front = s.wallL = s.wallR = s.near = s.flowSide = 0
      s.retina.fill(0)
      s.expansion = s.expandL = s.expandR = s.upper * 0.35
      feedback(fly, s, cut)
    }
  }
  const start = w.ms,
    end = start + 300000
  const events = t.activeFlight ? [t.activeFlight] : []
  const carry = events.length
  const begin = process.cpuUsage()
  const history = []
  let last = start,
    air = 0,
    awake = 0,
    rim = 0
  while (w.ms < end && a.alive) {
    const until = environment(w, end)
    if (lit) w.light = 1
    const before = t.air.total
    const dt = w.stepUntil(until)
    if (t.air.total > before) events.push(t.activeFlight ?? t.events.at(-1))
    if (t.air.airborne) air += dt
    if (a.sleep.wake > 0.5) awake += dt
    if (a.mech.strike) rim += dt
    if (w.ms >= last + 1000) {
      last += 1000
      const p = [
        w.ms,
        a.e,
        a.thermal.water,
        +t.air.airborne,
        t.air.total,
        t.landed,
        a.brain.pn,
        f.oa,
        f.evidence,
        f.driveMean,
        a.sleep.wake,
        a.stats.foodNL,
        a.stats.waterNL,
        +a.physical.support,
      ]
      assert.ok(p.every(Number.isFinite))
      history.push(p.map((z) => +z.toFixed(8)))
    }
  }
  const finish = copy(sample(w))
  if (arm === 'original') assert.deepEqual(finish, trace[end / 300000])
  const use = process.cpuUsage(begin)
  return {
    hour,
    arm,
    initial,
    finish,
    events,
    carry,
    air,
    awake,
    rim,
    history,
    cpu: (use.user + use.system) / 1e6,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
for (const hour of meta.hours) {
  const missing = Object.keys(treatments).filter((k) => !rows.some((q) => q.hour === hour && q.arm === k))
  if (!missing.length) continue
  const bytes = await checkpoint(hour * 3600000)
  for (const arm of missing) {
    const q = run(bytes, arm, hour)
    const f = q.finish.flies[0]
    console.log(
      hour,
      arm,
      q.events.length - q.carry,
      q.air,
      f.consumed - q.initial.flies[0].consumed,
      f.e,
      q.cpu,
    )
    rows.push(q)
    await writeFile(file.pathname + '.tmp', JSON.stringify({ ...meta, rows }) + '\n')
    await rename(file.pathname + '.tmp', file)
  }
}
