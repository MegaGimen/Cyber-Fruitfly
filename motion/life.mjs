// Transfer the same opaque inner surfaces to both long-duration bodies.
// A parallel, empty optical channel is used only in the masking control.
import { Habitat, target } from '../habitat/world.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { integrate } from '../habitat/facility.mjs'
import { sample } from '../habitat/daily.mjs'
import { sense, sensors } from '../habitat/sense.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { screen } from '../observe/world/screens.mjs'
import { revision } from '../habitat/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { abs, max, min, hypot } = Math
const r = (x) => Number(x.toFixed(6))
const marks = ['front', 'wallL', 'wallR', 'near', 'flowSide', 'expansion', 'expandL', 'expandR']
function mask(w) {
  const a = w.flies[0],
    t = a.thorax,
    read = t.feedback.bind(t)
  // The second optical sampler owns its own state. No environmental
  // or motor variables are copied back except the seven retinal rays
  // and the visual summaries computed from them. In particular terrain,
  // odor attenuation, wing clearance, contact and noise are untouched.
  const optical = Object.assign(Object.create(a), { stimulus: sensors(), thorax: {}, expanded: 0 })
  const scene = Object.assign(Object.create(w), { boxes: [], food: [], flies: [optical], rand: () => 0.5 })
  let last = 0
  t.feedback = (fly, s, cut) => {
    const dt = (w.ms - last) * 0.001
    last = w.ms
    sense(scene, optical, w.env, dt)
    for (const k of marks) s[k] = optical.stimulus[k]
    for (let i = 0; i < s.retina.length; i++) s.retina[i] = optical.stimulus.retina[i]
    read(fly, s, cut)
  }
}
export const columns =
  'ms x y z speed foot lip foodNL front wallLeft wallRight hit heading leftOdor rightOdor strike'.split(' ')
export const settings = { x: -12, y: 0, energy: 0.32, water: 0.94 }
export const cases = []
for (const seed of [148391, 64067, 172933])
  for (const side of [1, -1]) {
    for (const form of ['high', 'wide'])
      for (const arm of ['intact', 'occluded', 'deafferent']) cases.push({ seed, side, form, arm })
    for (const arm of ['absent', 'maskedAbsent']) cases.push({ seed, side, form: 'empty', arm })
  }
export function release(q, version, instrument = null) {
  const { form, arm, side, seed } = q
  const box = screen(form, side)
  const env = ambient({ temperature: 25, windX: -8, windY: -side * 2.7 })
  const cfg = integrate({
    seed,
    flies: [{ ...settings }],
    env,
    boxes: form === 'empty' ? [] : [box],
    food: [target(6, side * 3.2, { units: 3.4, r: 4.9, protein: 0.7, acv: 0, molarity: 0.7 })],
    cut: { bristle: arm === 'deafferent' },
  })
  const w = new Habitat(cfg)
  if (version === 'floor') install(w, lock.parameters)
  if (arm === 'occluded' || arm === 'maskedAbsent') mask(w)
  const observe = instrument?.(w)
  const a = w.flies[0],
    m = a.mech,
    t = a.thorax
  const impact = m.impact.bind(m)
  let inner = false,
    outer = false
  m.impact = (v, nx, ny) => {
    const border = nx ? abs(abs(v.x) - (w.limits.x - radius)) : abs(abs(v.y) - (w.limits.y - radius))
    if (border < 1e-7) outer = true
    else inner = true
    return impact(v, nx, ny)
  }
  const x = {
    firstBump: null,
    touchMS: 0,
    visits: 0,
    rimMS: 0,
    shift: 0,
    firstShift: null,
    crossed: null,
    cleared: null,
    lip: null,
    sip: null,
    through: 0,
    over: 0,
  }
  const clips = [],
    points = []
  let old = a.x,
    prior = false,
    next = 0
  const began = process.cpuUsage(),
    start = performance.now()
  for (const end of [6400, 30000]) {
    while (w.ms < end) {
      outer = inner = false
      w.env = weather(env, w.t)
      const ms = w.stepUntil(end)
      if (inner) {
        x.firstBump ??= w.ms
        x.touchMS += ms
        if (!prior) x.visits++
      }
      if (outer) x.rimMS += ms
      prior = inner
      if (x.firstBump === null && a.x < box.left - 0.8) {
        x.shift = max(x.shift, a.y * side)
        if (a.y * side > 2) x.firstShift ??= w.ms
      }
      if (form !== 'empty' && a.x > box.left && a.x < box.right) {
        if (a.y > box.bottom && a.y < box.top && a.z < box.height) x.through++
        if (a.z > box.height) x.over++
      }
      if (old < box.right && a.x >= box.right) x.crossed ??= w.ms
      if (!inner && a.x > box.right + 1.5) x.cleared ??= w.ms
      old = a.x
      const s = a.stimulus
      if (s.lipTouch[0] + s.lipTouch[1] > 0) x.lip ??= w.ms
      if (a.stats.foodNL > 0) x.sip ??= w.ms
      if (w.ms >= next) {
        const p = [
          w.ms,
          a.x,
          a.y,
          a.z,
          a.speed,
          m.foot,
          s.lipTouch[0] + s.lipTouch[1],
          a.stats.foodNL,
          s.front,
          s.wallL,
          s.wallR,
          +inner,
          a.yaw,
          s.left,
          s.right,
          m.strike,
        ]
        assert.ok(p.length === columns.length && p.every(Number.isFinite))
        points.push(p.map(r))
        observe?.(w)
        next += 50
      }
    }
    assert.equal(x.through, 0)
    if (form === 'empty') assert.equal(x.visits, 0)
    if (x.sip) assert.ok(x.lip && x.sip >= x.lip)
    assert.ok(a.alive && w.maxError < 1e-5)
    clips.push({
      ...x,
      until: end,
      swallowed: a.stats.foodNL,
      flight: t.air.total,
      wingWall: t.wallSeconds,
      wingRoof: t.roofSeconds,
      energy: a.e,
      water: a.thermal.water,
    })
  }
  const cpu = process.cpuUsage(began)
  return {
    ...q,
    clips,
    points,
    final: sample(w),
    cpu: (cpu.user + cpu.system) / 1e6,
    elapsed: (performance.now() - start) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const version = process.argv[2]
  assert.ok(['floor', 'original'].includes(version))
  assert.deepEqual(await seal(), lock)
  const file = new URL('../results/life/room-' + version + '.json', import.meta.url)
  const meta = {
    version,
    revision,
    cases,
    columns,
    settings,
    source: version === 'floor' ? lock.hashes : revision,
  }
  const rows = []
  if (process.argv.includes('--resume')) {
    try {
      const { rows: past, ...head } = JSON.parse(await readFile(file))
      assert.deepEqual(head, meta)
      rows.push(...past)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const q of cases.slice(rows.length)) {
    const x = release(q, version)
    if (q.arm === 'maskedAbsent') {
      const ref = rows.at(-1)
      assert.deepEqual(x.points, ref.points)
      assert.deepEqual(x.clips, ref.clips)
      assert.deepEqual(x.final, ref.final)
    }
    rows.push(x)
    await writeFile(file.pathname + '.part', JSON.stringify({ ...meta, rows }) + '\n')
    await rename(file.pathname + '.part', file)
    const stats = x.clips[1]
    console.log(
      version,
      rows.length,
      q.seed,
      q.side,
      q.form,
      q.arm,
      stats.firstBump,
      stats.touchMS,
      r(stats.shift),
      stats.cleared,
      stats.sip,
      r(stats.swallowed),
      r(x.cpu),
    )
  }
}
