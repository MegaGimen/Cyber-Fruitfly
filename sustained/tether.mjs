// Fixed external grating and a mechanical mount for Fig. 3/4 comparisons.
// Motor cells, calcium and wing movement remain free. Not a free-flight run.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { Habitat } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { verticalImage } from '../motor/retina.mjs'
import { mean } from '../motor/connect.mjs'
export const trialSeeds = [40000, 40173, 40346]
const { PI, min, max, cos } = Math
const r = (x) => +x.toFixed(8) || 0
export const speeds = [112.5, 75, 37.5, 25, 12.5, 0, -12.5, -25, -37.5, -75, -112.5]
export const columns =
  'ms left right stroke frequency force DNa10 b3 i1 i2 tonic drive flow0 flow1 extension pulses'.split(
    ' ',
  )
const frame = (w) => {
  const a = w.flies[0],
    p = a.body,
    b = a.brain,
    u = b.wings,
    t = a.thorax
  const q = (k) => 0.5 * (u.steerMN[k * 2] + u.steerMN[k * 2 + 1])
  const z = [
    w.ms,
    p.left,
    p.right,
    p.stroke,
    p.frequency,
    t.force,
    mean(u.vertical),
    q(2),
    q(3),
    q(4),
    u.tonic,
    mean(u.drive),
    u.flow[0],
    u.flow[1],
    t.flex,
    t.pulses,
  ]
  assert.ok(z.every(Number.isFinite) && z.length === columns.length)
  return z.map(r)
}
const factory = (seed) =>
  install(
    new Habitat(
      integrate({
        seed,
        env: ambient({ windX: 0, gust: 0, temperature: 25 }),
        cut: {},
        food: [],
        flies: [{ x: -12, y: 0, energy: 0.49, water: 0.94 }],
      }),
    ),
    lock.parameters,
  )
export function prepare(seed) {
  const w = factory(seed),
    history = []
  while (w.ms < 4000) {
    w.env = weather(w.cfg.env, w.t)
    w.light = 1
    w.stepUntil(4000)
    history.push(frame(w))
  }
  const tag = lock.tag + '-setup-' + seed
  const x = saveTree(w, tag)
  const ready = w.flies[0].thorax.air.airborne
  return { ready, seed, history, copy: () => restoreTree(x, () => factory(seed), tag) }
}
export function mount(w, speed, cut) {
  const a = w.flies[0],
    p = a.body,
    t = a.thorax,
    b = a.brain,
    m = a.mech
  // Fix translational degrees of freedom, relieve contact force, and remove
  // optic flow due to the body's own translation. No imposed wing forces.
  p.vx = p.vy = p.rot = a.turn = a.speed = a.vz = 0
  m.foot = m.tip = m.hind = m.strike = t.obstruction = t.loss = 0
  a.physical.support = false
  b.wings.vision.ready = false
  w.cut.DNa10 = !!cut
  const feedback = t.feedback.bind(t)
  t.feedback = (fly, s, block) => {
    const elapsed = min(3000, max(0, w.ms - 7000)) * 0.001
    // Positive reported grating speeds are upward, whereas increasing
    // the phase in verticalImage() is downward optic motion.
    verticalImage(0, s.panorama, -(PI / 180) * speed * elapsed)
    s.retina.fill(0)
    for (const k of [
      'near',
      'wallL',
      'wallR',
      'front',
      'flowSide',
      'flow',
      'surface',
      'lower',
      'upper',
      'canopy',
      'expansion',
      'expandL',
      'expandR',
      'motion',
      'bristleL',
      'bristleR',
    ])
      s[k] = 0
    feedback(fly, s, block)
  }
  m.integrate = () => {
    m.wingForce = t.force * cos(0.057 - p.pitch)
    m.firstImpact = 0
  }
  return w
}
export function held(prep, velocity, off, modifier = null) {
  const w = mount(prep.copy(), velocity, off)
  if (modifier) modifier(w)
  const a = w.flies[0],
    t = a.thorax
  const initial = [a.x, a.y, a.z]
  const series = [frame(w)]
  let quiet = 0,
    longest = 0
  while (w.ms < 11000) {
    w.env = weather(w.cfg.env, w.t)
    w.stepUntil(w.ms + 10)
    const f = frame(w)
    series.push(f)
    if (w.ms > 5000) {
      quiet = f[3] <= 0.25 ? quiet + 10 : 0
      longest = max(longest, quiet)
    }
  }
  assert.deepEqual([a.x, a.y, a.z], initial)
  assert.deepEqual(series[0], prep.history.at(-1))
  assert.ok(a.alive && w.maxError < 1e-5)
  return { seed: prep.seed, ready: prep.ready, velocity, off, quietMS: longest, series }
}
export async function procedure() {
  const sha = createHash('sha256').update(JSON.stringify(lock))
  for (const k of ['TETHER.md', 'tether.mjs']) sha.update(await readFile(new URL(k, import.meta.url)))
  return sha.digest('hex')
}
export async function calculate(name, seeds, variants, version, choose = () => null, axis = speeds) {
  assert.deepEqual(await seal(), lock)
  const path = new URL('../results/night/' + name + '.json', import.meta.url)
  const cases = seeds.flatMap((seed) =>
    variants.flatMap((arm) =>
      axis.flatMap((velocity) => [false, true].map((off) => ({ seed, arm, velocity, off }))),
    ),
  )
  const setup = { version, columns, cases }
  let rows = [],
    setupDigests = {}
  if (process.argv.includes('--resume')) {
    try {
      const old = JSON.parse(await readFile(path))
      rows = old.rows
      setupDigests = old.setupDigests
      for (const k of Object.keys(setup)) assert.deepEqual(old[k], setup[k])
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  let prep
  for (const item of cases.slice(rows.length)) {
    if (prep?.seed !== item.seed) {
      prep = prepare(item.seed)
      const z = createHash('sha256').update(JSON.stringify(prep.history)).digest('hex')
      if (setupDigests[item.seed]) assert.equal(setupDigests[item.seed], z)
      setupDigests[item.seed] = z
    }
    const before = process.cpuUsage(),
      start = performance.now()
    const record = held(prep, item.velocity, item.off, choose(item.arm))
    const use = process.cpuUsage(before)
    rows.push({
      ...record,
      arm: item.arm,
      cpu: (use.user + use.system) * 1e-6,
      peakKiB: process.resourceUsage().maxRSS,
      seconds: (performance.now() - start) * 0.001,
    })
    if (rows.length % 6 === 0 || rows.length === cases.length) {
      await writeFile(path.pathname + '.part', JSON.stringify({ ...setup, setupDigests, rows }) + '\n')
      await rename(path.pathname + '.part', path)
      console.log(
        rows.length,
        item.seed,
        item.arm,
        item.velocity,
        record.ready,
        record.quietMS,
        rows.at(-1).peakKiB,
      )
    }
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await calculate('altitude-tether', trialSeeds, ['original'], await procedure())
}
