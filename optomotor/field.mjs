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
import { bearing } from '../airborne/bearing.mjs'
import { monitor } from '../airborne/loads.mjs'
import { attach } from './route.mjs'
const old = [622081, 687109],
  fresh = [921193, 952223, 980237]
const arms = ['combined', 'noContrast', 'noCord', 'off']
const plan = [...old, ...fresh].flatMap((seed) =>
  [1, -1].flatMap((side) => (old.includes(seed) ? ['combined'] : arms).map((arm) => ({ seed, side, arm }))),
)
const h = createHash('sha256').update(await source())
for (const k of [
  'field.mjs',
  'FIELD.md',
  'route.mjs',
  'contacts.json',
  '../airborne/bearing.mjs',
  '../airborne/loads.mjs',
  '../airborne/FORAGE.md',
])
  h.update(await readFile(new URL(k, import.meta.url)))
const tag = h.digest('hex')
const columns =
  'ms x y z food supported serial wall edge wing roof signal oa upper jump lip dnR dnL torque vx vy yaw'.split(
    ' ',
  )
const path = new URL('../results/life/optic-field.json', import.meta.url)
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
        boxes: [screen('high', side)],
        food: [target(6, side * 3.2, { units: 3.4, r: 4.9, protein: 0.7, acv: 0, molarity: 0.7 })],
        cut: { noContrast: arm === 'combined' || arm === 'noContrast' },
      }),
    ),
    lock.parameters,
  )
  bearing(w, 'static')
  mount(w, 'fast')
  const f = w.flies[0].brain.environment.flight,
    original = f.afferents.bind(f)
  f.afferents = (brain, s, cut) => original(brain, s, { ...cut, odorHistory: true })
  const slip = attach(w, { noCord: true, DNp15: arm === 'off' || arm === 'noContrast' })
  return { env, w, f, slip }
}
function run(q) {
  const init = process.cpuUsage(),
    at = performance.now()
  const { env, w, f, slip } = start(q)
  const a = w.flies[0],
    t = a.thorax,
    m = a.mech,
    loads = monitor(w),
    impact = m.impact.bind(m)
  const early = []
  let flightMS = 0,
    totalTurn = 0,
    up = 0,
    far = null
  const rows = [],
    events = []
  let contact = 0,
    next = 0,
    wall = 0,
    edge = 0,
    wing = 0,
    roof = 0,
    lip = null,
    sip = null,
    meal = null,
    clear = null
  m.impact = (v, nx, ny) => {
    const gap = nx ? w.limits.x - Math.abs(v.x) : w.limits.y - Math.abs(v.y)
    contact |= Math.abs(gap - radius) < 1e-7 ? 2 : 1
    return impact(v, nx, ny)
  }
  let track = null
  while (w.ms < 75000) {
    contact = 0
    w.env = weather(env, w.t)
    const x = a.x,
      y = a.y
    const dt = w.stepUntil(w.ms < 10000 ? 10000 : 75000)
    assert.ok(a.alive && w.maxError < 1e-5)
    const load = loads.pop()
    assert.ok(!loads.length && load[0] === w.ms)
    if (contact & 1) wall += dt
    if (contact & 2) edge += dt
    wing += load[1] + load[2]
    if (a.z >= w.limits.z - 1e-6) roof += dt
    if (t.activeFlight && !track) {
      track = { serial: t.air.total, start: t.activeFlight.start, from: null, pass: null, land: null }
      events.push(track)
    }
    if (track) {
      if (a.physical.support) {
        track.land = w.ms
        track = null
      } else if (track.pass === null) {
        assert.ok(t.activeFlight)
        if (contact || load[1] || load[2] || a.z >= w.limits.z - 1e-6 || a.z < 4) track.from = null
        else if (a.x < -5 - radius) track.from ??= w.ms
        else if (a.x > -1.5 && track.from !== null) track.pass = w.ms
      }
    }
    if (w.ms <= 10000) {
      if (t.activeFlight) {
        flightMS += dt
        totalTurn += (Math.abs(a.turn) * dt) / 1000
        up -= ((a.x - x) * env.windX + (a.y - y) * env.windY) / Math.hypot(env.windX, env.windY)
        if (a.x > -1.5) far ??= w.ms
      }
      if (w.ms >= next)
        early.push([w.ms, a.x, a.y, a.z, a.stats.foodNL, ...slip.dn].map((x) => +x.toFixed(7)))
    }
    const taste = a.stimulus.lipTouch[0] + a.stimulus.lipTouch[1]
    if (taste > 0) lip ??= w.ms
    if (a.stats.foodNL > 0) sip ??= w.ms
    if (a.stats.foodNL >= 1) meal ??= w.ms
    if (a.x > -1.5) clear ??= w.ms
    if (
      w.ms >= next ||
      [lip, sip, meal, clear, track?.from, track?.pass, events.at(-1)?.land].includes(w.ms)
    ) {
      const row = [
        w.ms,
        a.x,
        a.y,
        a.z,
        a.stats.foodNL,
        +a.physical.support,
        track?.serial ?? 0,
        wall,
        edge,
        wing,
        roof,
        f.evidence,
        f.oa,
        f.wingSignal,
        f.legSignal,
        taste,
        ...slip.dn,
        t.moment,
        a.body.vx,
        a.body.vy,
        a.yaw,
      ]
      assert.ok(row.every(Number.isFinite))
      rows.push(row.map((v) => +v.toFixed(7)))
      if (w.ms >= next) next += 100
    }
  }
  assert.equal(events.length, t.air.total)
  const cpu = process.cpuUsage(init)
  return {
    ...q,
    early,
    flightMS,
    totalTurn,
    up,
    far,
    rows,
    events,
    clear,
    lip,
    sip,
    meal,
    error: w.maxError,
    final: sample(w),
    cpu: (cpu.user + cpu.system) / 1e6,
    elapsed: (performance.now() - at) * 0.001,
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
  console.log(
    records.length,
    q.seed,
    q.side,
    q.arm,
    r.events.length,
    r.events.filter((e) => e.pass).length,
    r.clear,
    r.sip,
    r.meal,
    r.peakKiB,
  )
}
