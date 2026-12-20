import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat, target } from '../habitat/world.mjs'
import { sample } from '../habitat/daily.mjs'
import { integrate } from '../habitat/facility.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { screen } from '../observe/world/screens.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { mount } from '../retinal/adaptation.mjs'
import { source } from '../retinal/trials.mjs'
import { bearing } from './bearing.mjs'
import { monitor } from './loads.mjs'
const cuts = {
  original: {},
  noContrast: { noContrast: true },
  both: { olfA: true, olfB: true },
  olfA: { olfA: true },
  olfB: { olfB: true },
  PFNa: { PFNa: true },
  EPG: { EPG: true },
  PFL3: { PFL3: true },
  haltere: { haltere: true },
  sum: {},
}
const plan = [622081, 687109].flatMap((seed) =>
  [1, -1].flatMap((side) => Object.keys(cuts).map((arm) => ({ seed, side, arm }))),
)
const h = createHash('sha256').update(await source())
for (const k of ['course.mjs', 'COURSE.md', 'forage.mjs', 'bearing.mjs', 'loads.mjs'])
  h.update(await readFile(new URL(k, import.meta.url)))
const tag = h.digest('hex')
const columns = 'ms x y z food air yaw rot pitch pn olf steering compass sat turn torque wing support'.split(
  ' ',
)
const path = new URL('../results/life/course.json', import.meta.url)
assert.deepEqual(await seal(), lock)
function start(q) {
  const { seed, side, arm } = q
  const env = ambient({ temperature: 25, windX: -8, windY: -side * 2.7 })
  const w = install(
    new Habitat(
      integrate({
        seed,
        env,
        flies: [{ x: -30, y: 0, energy: 0.49, water: 0.94 }],
        boxes: arm === 'absent' ? [] : [screen('high', side)],
        food: [target(6, side * 3.2, { units: 3.4, r: 4.9, protein: 0.7, acv: 0, molarity: 0.7 })],
        cut: { ...cuts[arm] },
      }),
    ),
    lock.parameters,
  )
  bearing(w, 'static')
  mount(w, 'fast')
  const f = w.flies[0].brain.environment.flight,
    original = f.afferents.bind(f)
  f.afferents = (brain, s, cut) => original(brain, s, { ...cut, odorHistory: true })
  return { env, w, f }
}
function run(q) {
  const init = process.cpuUsage()
  const { env, w } = start(q)
  const a = w.flies[0],
    t = a.thorax,
    b = a.brain,
    m = a.mech
  const loads = monitor(w),
    rows = []
  let held = null
  if (q.arm === 'sum') {
    const read = b.compass.step.bind(b.compass),
      aff = b.wings.afferents.bind(b.wings)
    b.compass.step = (...args) => {
      const result = read(...args)
      assert.equal(held, null)
      held = b.olf
      b.olf = 0
      return result
    }
    b.wings.afferents = (...args) => {
      assert.notEqual(held, null)
      b.olf = held
      held = null
      aff(...args)
    }
  }
  let ms = 0,
    turn = 0,
    up = 0,
    wing = 0,
    wall = 0,
    far = null,
    next = 0
  while (w.ms < 10000) {
    const x = a.x,
      y = a.y
    w.env = weather(env, w.t)
    const dt = w.stepUntil(10000)
    assert.ok(a.alive && w.maxError < 1e-5 && held === null)
    const load = loads.pop()
    if (t.activeFlight) {
      ms += dt
      turn += (Math.abs(a.turn) * dt) / 1000
      up -= ((a.x - x) * env.windX + (a.y - y) * env.windY) / Math.hypot(env.windX, env.windY)
      wing += load[1] + load[2]
      if (m.strike) wall += dt
      if (a.x > -1.5) far ??= w.ms
    }
    if (w.ms >= next) {
      const row = [
        w.ms,
        a.x,
        a.y,
        a.z,
        a.stats.foodNL,
        t.activeFlight ? t.air.total : 0,
        a.yaw,
        a.turn,
        a.body.pitch,
        b.pn,
        b.olf,
        b.steer,
        b.compass.error,
        Math.tanh(b.olf * 2120),
        b.turnL - b.turnR,
        t.moment,
        wing,
        +a.physical.support,
      ]
      assert.ok(row.every(Number.isFinite))
      rows.push(row.map((v) => +v.toFixed(7)))
      next += 100
    }
  }
  const cpu = process.cpuUsage(init)
  return {
    ...q,
    rows,
    events: t.events,
    ms,
    turn,
    up,
    wing,
    wall,
    far,
    error: w.maxError,
    cpu: (cpu.user + cpu.system) / 1e6,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
let records = []
if (process.argv.includes('--resume')) {
  try {
    const d = JSON.parse(await readFile(path))
    assert.equal(tag, d.tag)
    assert.deepEqual(plan, d.plan)
    records = d.records
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const q of plan.slice(records.length)) {
  const r = run(q)
  records.push(r)
  await writeFile(path.pathname + '.part', JSON.stringify({ tag, columns, plan, records }) + '\n')
  await rename(path.pathname + '.part', path)
  console.log(records.length, q.arm, r.ms, (r.turn / (2 * Math.PI)).toFixed(1), r.up.toFixed(2), r.far)
}
