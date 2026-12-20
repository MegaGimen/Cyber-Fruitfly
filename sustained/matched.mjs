// Conditional perturbations on separate copies of an already executed
// release. Never write back to the long run, including its checkpoints.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { Habitat } from '../habitat/world.mjs'
import { environment, sample } from '../habitat/daily.mjs'
import { sensors, sense } from '../habitat/sense.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import plan from '../night/freeze.json' with { type: 'json' }
import lock from '../wake/registration.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'
const { max, abs } = Math
const q = (x) => +x.toFixed(7) || 0
const sha = (s) => createHash('sha256').update(s).digest('hex')
export const spec = plan.crossing[0]
const code = sha(await readFile(new URL('../night/extended.mjs', import.meta.url)))
export const tag = sha(JSON.stringify([lock.tag, lock.hashes, lock.parameters, code, spec]))
export const initial = 41400000,
  until = 41700000
const starts = [41425330, 41489860, 41556630, 41693630]
const arms = {
  intact: {},
  noGround: { noGroundFlow: true },
  noVertical: { DNa10: true },
  noLanding: { landing: true },
  noFront: { frontFlight: true },
  noSeek: { seekFlight: true },
  noFeedback: { airFeedback: true },
  noBristle: { bristle: true },
  noArista: { JOwind: true },
  noOdor: {},
  noWalls: {},
}
const columns =
  'ms x y z vx vy vz supported peakStroke frequency force extraBody obstruction tonic DNgDrive boost arrest unloaded DNa10 transfer legData reach lower upper near front OA odor brake pressure contact hunger wake temp pulse calcium windX windY'.split(
    ' ',
  )
export const build = () => install(new Habitat(structuredClone(spec.cfg)), lock.parameters)
export const step = (w, end) => w.stepUntil(environment(w, end))
const copy = (x) => JSON.parse(JSON.stringify(x))
async function local(hours) {
  const dir = process.env.CYBER_FLIGHT_STATES
  if (!dir) return null
  const file = join(dir, hours === 11.5 ? '41400000.v8.gz' : '1-12-normal.45000000.v8.gz')
  const buf = await readFile(file)
  return restoreTree(buf, () => ({ w: build(), book: {} }), tag)
}
async function original() {
  const pair = await local(11.5)
  const w = pair?.w ?? build()
  if (pair) assert.equal(w.ms, initial)
  else {
    while (w.ms < initial) {
      step(w, initial)
      if (w.ms % 1800000 === 0) console.log('reconstruction', w.ms)
    }
  }
  assert.equal(w.flies[0].thorax.air.total, 13)
  return w
}
export function audit(w) {
  const a = w.flies[0],
    b = a.brain,
    s = a.stimulus,
    t = a.thorax,
    f = b.wings,
    p = a.body,
    m = a.mech
  const row = [
    w.ms,
    a.x,
    a.y,
    a.z,
    p.vx,
    p.vy,
    a.vz,
    +a.physical.support,
    p.stroke,
    p.frequency,
    m.wingForce,
    m.floorField.bodyForce,
    t.obstruction,
    f.tonic,
    mean(f.drive),
    mean(f.boost),
    f.arrest,
    f.unloaded,
    mean(f.vertical),
    mean(f.land),
    t.flex,
    f.reach,
    s.lower,
    s.upper,
    s.near,
    s.front,
    b.environment.flight.oa,
    b.pn,
    b.brake,
    f.pressure,
    b.contact,
    b.hunger,
    a.sleep.wake,
    a.thermal.thorax,
    t.pulses,
    mean(p.calcium),
    w.env.windX,
    w.env.windY,
  ]
  if (row.length !== columns.length || !row.every(Number.isFinite))
    throw Error('readout ' + columns.filter((name, k) => !Number.isFinite(row[k])))
  return row.map(q)
}
function isolate(w, arm) {
  const a = w.flies[0],
    t = a.thorax
  Object.assign(w.cut, arms[arm])
  Object.assign(w.dark, arms[arm])
  if (arm === 'noGround') assert.ok(a.mech.tdt.cut.noGroundFlow)
  if (arm === 'noOdor') for (const f of w.food) f.emit = false
  if (arm !== 'noWalls') return
  // Retain all air, contact, odor, floor, and ceiling inputs. Only the
  // horizontal optical view is rerendered with remote boundaries.
  const optical = Object.assign(Object.create(a), {
    stimulus: sensors(),
    thorax: { lower: t.lower, upper: t.upper },
    expanded: a.expanded,
  })
  const scene = Object.assign(Object.create(w), {
    boxes: [],
    food: [],
    flies: [optical],
    rand: () => 0.5,
    limits: { ...w.limits, x: 1e6, y: 1e6 },
  })
  let last = w.ms
  const read = t.feedback.bind(t)
  t.feedback = (a, s, cut) => {
    const dt = (w.ms - last) * 0.001
    last = w.ms
    sense(scene, optical, w.env, dt)
    for (const k of ['front', 'wallL', 'wallR', 'near', 'flowSide', 'expansion', 'expandL', 'expandR'])
      s[k] = optical.stimulus[k]
    for (let j = 0; j < s.retina.length; j++) s.retina[j] = optical.stimulus.retina[j]
    read(a, s, cut)
  }
}
export function branch(w, arm, key) {
  const a = w.flies[0],
    t = a.thorax
  const from = w.ms,
    stop = from + 8000
  const trace = [audit(w)]
  const base = t.air.total
  let firstContact = null,
    roof = 0,
    rim = 0
  isolate(w, arm)
  while (w.ms < stop) {
    const ms = step(w, stop)
    assert.ok(a.alive && w.maxError < 1e-5)
    if (firstContact === null) {
      trace.push(audit(w))
      rim += a.mech.strike ? ms : 0
      roof += a.z > w.limits.z - 0.25 ? ms : 0
      if (a.physical.support) firstContact = w.ms
    }
  }
  const e = t.events.find((z) => Math.abs(z.start * 1000 - key) < 0.00001)
  const summary = e ? copy(e) : null
  return {
    start: key,
    arm,
    from,
    firstContact,
    trace,
    roof,
    rim,
    episode: summary,
    total: t.air.total - base,
    ever: t.air.total,
    final: copy(sample(w)),
    error: w.maxError,
  }
}
async function main() {
  assert.deepEqual(await seal(), lock)
  const before = process.cpuUsage()
  const world = await original()
  const data = []
  const normal = audit(world)
  const captured = new Map()
  const baseline = new Map()
  const replay = await local(12.5)
  const ref = replay?.book.trace.find((t) => t.second === until / 1000)
  if (replay) assert.equal(replay.w.ms, 45000000)
  while (world.ms < until) {
    step(world, until)
    const z = world.ms
    const key = starts.find((v) => z === v + 10)
    if (key !== undefined) {
      assert.ok(!world.flies[0].physical.support)
      captured.set(key, saveTree(world, tag))
    }
    if (starts.some((k) => z >= k + 10 && z <= k + 8010)) baseline.set(z, audit(world))
  }
  const check = copy(sample(world))
  if (ref) assert.deepEqual(check, copy(ref))
  const direct = world.flies[0].thorax.events.filter((e) => e.start >= initial / 1000)
  assert.deepEqual(
    direct.map((e) => Math.round(e.start * 1000)),
    starts,
  )
  assert.equal(captured.size, 4)
  for (const [key, bytes] of captured) {
    for (const arm of Object.keys(arms)) {
      const w = restoreTree(bytes, build, tag)
      const x = branch(w, arm, key)
      assert.deepEqual(x.trace[0], baseline.get(key + 10))
      if (arm === 'intact') {
        const event = direct.find((z) => Math.round(z.start * 1000) === key)
        assert.deepEqual(x.episode, copy(event))
        for (const z of x.trace) assert.deepEqual(z, baseline.get(z[0]))
        assert.equal(x.firstContact, Math.round(event.touch * 1000))
      }
      data.push(x)
      console.log(
        key,
        arm,
        x.firstContact ? x.firstContact - key : null,
        x.episode?.clear,
        x.episode?.peak,
        x.episode?.impact,
      )
    }
  }
  const cpu = process.cpuUsage(before)
  const doc = {
    source: tag,
    procedure: sha(await readFile(fileURLToPath(import.meta.url))),
    spec: spec.id,
    columns,
    initial,
    until,
    starting: normal,
    final: check,
    starts,
    arms,
    data,
    performance: { cpu: (cpu.user + cpu.system) / 1e6, peakKiB: process.resourceUsage().maxRSS },
  }
  const file = new URL('../results/night/short-bouts.json', import.meta.url)
  if (process.argv.includes('--check')) {
    const old = JSON.parse(await readFile(file))
    delete old.performance
    delete doc.performance
    assert.deepEqual(doc, old)
  } else {
    await writeFile(file.pathname + '.part', JSON.stringify(doc) + '\n')
    await rename(file.pathname + '.part', file)
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
