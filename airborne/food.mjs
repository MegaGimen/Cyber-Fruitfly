import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat, target } from '../habitat/world.mjs'
import { sample } from '../habitat/daily.mjs'
import { integrate } from '../habitat/facility.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { sensors, sense } from '../habitat/sense.mjs'
import { screen } from '../observe/world/screens.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { mount } from '../retinal/adaptation.mjs'
import { source } from '../retinal/trials.mjs'
import { bearing } from './bearing.mjs'
import { monitor } from './loads.mjs'
function mask(w) {
  const a = w.flies[0],
    t = a.thorax,
    original = t.feedback.bind(t)
  const other = Object.assign(Object.create(a), {
    stimulus: sensors(),
    thorax: { lower: t.lower, upper: t.upper },
    expanded: a.expanded,
  })
  const scene = Object.assign(Object.create(w), { boxes: [], flies: [other], rand: () => 0.5 })
  let last = w.ms
  t.feedback = (fly, s, cut) => {
    sense(scene, other, w.env, (w.ms - last) * 0.001)
    last = w.ms
    for (const k of ['front', 'wallL', 'wallR', 'near', 'flowSide', 'expansion', 'expandL', 'expandR'])
      s[k] = other.stimulus[k]
    for (let j = 0; j < s.retina.length; j++) s.retina[j] = other.stimulus.retina[j]
    original(fly, s, cut)
  }
}
const { abs } = Math
const seeds = [622081, 687109],
  arms = ['intact', 'occluded', 'deafferent', 'noDN', 'odorless', 'prior', 'absent', 'maskedAbsent']
const plan = seeds.flatMap((seed) => [1, -1].flatMap((side) => arms.map((arm) => ({ seed, side, arm }))))
const h = createHash('sha256').update(await source())
for (const k of ['food.mjs', 'FOOD.md', 'bearing.mjs', 'loads.mjs'])
  h.update(await readFile(new URL(k, import.meta.url)))
const tag = h.digest('hex')
const columns = 'ms x y z air supported strike wing food lip energy leftOdor rightOdor yaw'.split(' ')
const path = new URL('../results/life/air-food.json', import.meta.url)
assert.deepEqual(await seal(), lock)
function run(q) {
  const start = process.cpuUsage(),
    at = performance.now()
  const { arm, side, seed } = q
  const box = screen('high', side)
  const absent = ['absent', 'maskedAbsent'].includes(arm),
    hidden = ['occluded', 'maskedAbsent'].includes(arm)
  const env = ambient({ temperature: 25, windX: -8, windY: -side * 2.7 })
  const cfg = integrate({
    seed,
    env,
    flies: [{ x: -30, y: 0, energy: 0.49, water: 0.94 }],
    boxes: absent ? [] : [box],
    food: [
      target(6, side * 3.2, {
        units: 3.4,
        r: 4.9,
        protein: 0.7,
        acv: 0,
        molarity: 0.7,
        aroma: arm === 'odorless' ? 0 : 1,
      }),
    ],
    cut: { bristle: arm === 'deafferent', DNp03: arm === 'noDN' },
  })
  const w = install(new Habitat(cfg), lock.parameters),
    a = w.flies[0],
    m = a.mech,
    t = a.thorax
  if (hidden) mask(w)
  if (arm !== 'prior') {
    // "static" installs only the bearing sensor. mount replaces the
    // hand-written contrast turn with the support-gated descending current.
    bearing(w, 'static')
    mount(w, 'fast', {}, hidden)
  }
  const loads = monitor(w)
  let hit = 0,
    rim = 0
  const impact = m.impact.bind(m)
  m.impact = (v, nx, ny) => {
    const gap = nx ? w.limits.x - abs(v.x) : w.limits.y - abs(v.y)
    if (abs(gap - radius) < 1e-7) rim = 1
    else hit = 1
    return impact(v, nx, ny)
  }
  const rows = [],
    events = []
  let touch = 0,
    edge = 0,
    wing = 0,
    roof = 0,
    firstHit = null,
    firstWing = null,
    lip = null,
    sip = null,
    meal = null,
    clear = null,
    next = 0
  let track = null
  while (w.ms < 75000) {
    hit = rim = 0
    w.env = weather(env, w.t)
    const dt = w.stepUntil(75000),
      s = a.stimulus
    assert.ok(w.maxError < 1e-5 && a.alive)
    const load = loads.pop()
    assert.ok(load && load[0] === w.ms && !loads.length)
    wing += load[1]
    if (load[1] > 0) firstWing ??= w.ms
    if (hit) firstHit ??= w.ms
    touch += dt * hit
    edge += dt * rim
    roof += dt * +(a.z >= w.limits.z - 1e-6)
    const contact = hit || rim || load[1] > 0 || load[2] > 0 || a.z >= w.limits.z - 1e-6
    if (t.activeFlight && !track) {
      track = { start: t.activeFlight.start, serial: t.air.total, from: null, pass: null, touch: null }
      events.push(track)
    }
    if (track) {
      if (!t.activeFlight || a.physical.support) {
        track.touch = w.ms
        track = null
      } else if (!track.pass) {
        if (contact || a.z < 4) track.from = null
        else if (a.x < box.left - radius) track.from ??= w.ms
        else if (a.x > box.right + 1.5 && track.from !== null) track.pass = w.ms
      }
    }
    if (a.x > box.right + 1.5) clear ??= w.ms
    if (s.lipTouch[0] + s.lipTouch[1] > 0) lip ??= w.ms
    if (a.stats.foodNL > 0) sip ??= w.ms
    if (a.stats.foodNL >= 1) meal ??= w.ms
    if (
      w.ms >= next ||
      [firstHit, firstWing, lip, sip, meal, clear, track?.pass, track?.from, events.at(-1)?.touch].includes(
        w.ms,
      )
    ) {
      const row = [
        w.ms,
        a.x,
        a.y,
        a.z,
        track?.serial ?? 0,
        +a.physical.support,
        +hit,
        wing,
        a.stats.foodNL,
        s.lipTouch[0] + s.lipTouch[1],
        a.e,
        s.left,
        s.right,
        a.yaw,
      ]
      assert.ok(row.every(Number.isFinite))
      rows.push(row.map((v) => +v.toFixed(7)))
      if (w.ms >= next) next += 100
    }
  }
  const cpu = process.cpuUsage(start)
  assert.equal(t.air.total, events.length)
  if (absent) assert.ok(!wing && !touch)
  return {
    ...q,
    events,
    rows,
    firstHit,
    firstWing,
    touch,
    edge,
    wing,
    roof,
    lip,
    sip,
    meal,
    clear,
    final: sample(w),
    error: w.maxError,
    cpu: (cpu.user + cpu.system) / 1e6,
    elapsed: (performance.now() - at) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
let records = []
if (process.argv.includes('--resume')) {
  try {
    const d = JSON.parse(await readFile(path))
    assert.equal(d.tag, tag)
    assert.deepEqual(d.plan, plan)
    records = d.records
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const q of plan.slice(records.length)) {
  const r = run(q)
  if (q.arm === 'maskedAbsent')
    for (const k of ['events', 'rows', 'final']) assert.deepEqual(r[k], records.at(-1)[k])
  records.push(r)
  await writeFile(path.pathname + '.part', JSON.stringify({ tag, columns, plan, records }) + '\n')
  await rename(path.pathname + '.part', path)
  console.log(
    records.length,
    q.seed,
    q.side,
    q.arm,
    r.events.length,
    r.events.filter((x) => x.pass).length,
    r.meal,
    r.clear,
    r.touch,
    r.wing,
    r.peakKiB,
  )
}
