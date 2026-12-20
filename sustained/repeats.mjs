// Restricted to copies of a preselected interval in a single animal.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { build, step, tag } from './matched.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'
const arms = {
  original: {},
  light: {},
  noOA: { OA: true },
  noInitiation: { initiation: true },
  noRecruit: { voluntary: true },
  noEscape: { escape: true },
  noOdor: {},
  noGround: { noGroundFlow: true },
  noWing: { airFeedback: true },
  noWind: { windExcitation: true },
}
const start = 39 * 3600000,
  end = start + 300000
const file = new URL('../results/night/frequent.json', import.meta.url)
const digest = createHash('sha256')
  .update(tag)
  .update(await readFile(new URL('./repeats.mjs', import.meta.url)))
  .digest('hex')
const copy = (v) => JSON.parse(JSON.stringify(v)),
  r = (x) => +x.toFixed(7) || 0
const columns =
  'ms z vx vy vz force stroke energy water hunger food pn OA drive ready initiation tonic power brake escape actualFoot roomNear touch'.split(
    ' ',
  )
const snap = (w) => {
  const a = w.flies[0],
    b = a.brain,
    t = a.thorax,
    u = b.environment.flight,
    f = b.wings,
    m = a.mech
  const vec = [
    w.ms,
    a.z,
    a.body.vx,
    a.body.vy,
    a.vz,
    m.wingForce,
    a.body.stroke,
    a.e,
    a.thermal.water,
    b.hunger,
    b.food,
    b.pn,
    u.oa,
    u.driveMean,
    u.ready,
    u.output,
    f.tonic,
    mean(f.drive),
    b.brake,
    f.startle,
    m.foot,
    a.stimulus.near,
    b.contact,
  ]
  if (!vec.every(Number.isFinite)) throw Error('observer')
  return vec.map(r)
}
async function history() {
  if (process.env.CYBER_FLIGHT_STATES) {
    const read = async (ms) =>
      restoreTree(
        await readFile(join(process.env.CYBER_FLIGHT_STATES, '1-12-normal.' + ms + '.v8.gz')),
        () => ({ w: build(), book: {} }),
        tag,
      )
    const w = (await read(start)).w
    const ref = (await read(start + 1800000)).book.trace.find((x) => x.second === end / 1000)
    assert.equal(w.ms, start)
    assert.ok(ref)
    return { w, ref }
  }
  const w = build()
  while (w.ms < start) step(w, start)
  const ref = JSON.parse(
    await readFile(new URL('../results/night/floor1/days/1-12-normal.json', import.meta.url)),
  ).book.trace.find((x) => x.second === end / 1000)
  return { w, ref }
}
function run(w, arm) {
  const a = w.flies[0],
    t = a.thorax,
    f = a.brain.wings
  assert.ok(a.alive && !t.activeFlight)
  const begin = t.air.total,
    landed = t.landed
  const initial = copy(sample(w))
  for (const status of [w.cut, w.dark, f.noContrast]) Object.assign(status, arms[arm])
  if (arm === 'noOdor') for (const item of w.food) item.emit = false
  const seconds = [],
    events = [],
    past = []
  let at = start + 1000,
    nearRoof = 0,
    strike = 0,
    air = 0,
    awake = 0
  const cpu = process.cpuUsage()
  while (w.ms < end && a.alive) {
    const boundary = environment(w, end)
    if (arm === 'light') w.light = 1
    const level = t.air.total
    const ms = w.stepUntil(boundary)
    if (a.z > w.limits.z - 0.25) nearRoof += ms
    if (a.mech.strike) strike += ms
    if (t.air.airborne) air += ms
    if (a.sleep.wake > 0.5) awake += ms
    const row = snap(w)
    if (w.ms >= at) {
      seconds.push(row)
      at += 1000
    }
    past.push(row)
    if (past.length > 128) past.shift()
    if (t.air.total !== level) {
      const e = t.activeFlight ?? t.events.at(-1)
      const onset = Math.round(e.start * 1000)
      assert.equal(t.air.total, level + 1)
      const samples = past.filter((z) => z[0] >= onset - 250 && z[0] <= onset)
      assert.equal(samples.at(-1)[0], onset)
      events.push({ e, samples })
    }
  }
  const used = process.cpuUsage(cpu)
  const finish = copy(sample(w))
  assert.equal(events.length, t.air.total - begin)
  assert.equal(events.filter((x) => x.e.touch != null).length, t.landed - landed)
  assert.ok(w.maxError < 1e-5)
  return {
    arm,
    initial,
    finish,
    events,
    seconds,
    air,
    awake,
    nearRoof,
    strike,
    cpu: (used.user + used.system) / 1e6,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
assert.deepEqual(await seal(), lock)
const { w, ref } = await history()
const blob = saveTree(w, digest)
const setup = { digest, start, end, tag, arms, columns, ref: copy(ref) }
const rows = []
if (process.argv.includes('--resume')) {
  try {
    const { rows: before, ...orig } = JSON.parse(await readFile(file))
    assert.deepEqual(orig, setup)
    rows.push(...before)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const arm of Object.keys(arms).slice(rows.length)) {
  const x = run(restoreTree(blob, build, digest), arm)
  if (arm === 'original') assert.deepEqual(x.finish, setup.ref)
  else assert.deepEqual(x.initial, rows[0].initial)
  rows.push(x)
  await writeFile(file.pathname + '.part', JSON.stringify({ ...setup, rows }) + '\n')
  await rename(file.pathname + '.part', file)
  console.log(arm, x.events.length, x.air, x.strike, x.awake, x.finish.flies[0].e, x.cpu)
}
