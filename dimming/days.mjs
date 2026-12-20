import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment, summary } from '../habitat/daily.mjs'
import { grade } from '../habitat/grades.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import origin from '../night/freeze.json' with { type: 'json' }
import { probe, extend } from './contact.mjs'

assert.deepEqual(await seal(), lock)
const out = new URL('../results/night/antenna/', import.meta.url)
const source = createHash('sha256')
for (const name of [
  'DAYS.md',
  'days.mjs',
  'contact.mjs',
  '../wake/registration.json',
  '../night/freeze.json',
])
  source.update(await readFile(new URL(name, import.meta.url)))
const version = source.digest('hex')
const end = 48 * 3600000
const config = { noLeg: true }
function build(spec, original = false) {
  const w = install(new Habitat(structuredClone(spec.cfg)), lock.parameters)
  const t = w.flies[0].thorax
  if (!original) {
    // Restoring a tree recreates the prototype, never a callback bound
    // to a fly from a different state.
    class ContactThorax extends t.constructor {
      feedback(a, s, cut) {
        const w = this.brightness.env
        const dt = w.ms - this.lastProbe
        this.lastProbe = w.ms
        if (!cut.bristle) {
          const l = s.bristleL,
            r = s.bristleR
          if (probe(w, a, s, config).antenna) this.antennaMS += dt
          if (l !== s.bristleL || r !== s.bristleR) this.changedMS += dt
        }
        super.feedback(a, s, cut)
      }
    }
    Object.setPrototypeOf(t, ContactThorax.prototype)
    t.lastProbe = t.antennaMS = t.changedMS = 0
  }
  return { w, trace: [sample(w)], exposure: [0, 0], events: [], strikes: [0, 0] }
}
function advance(ex, until) {
  const { w, trace, exposure, events, strikes } = ex
  const a = w.flies[0],
    t = a.thorax
  while (w.ms < until && a.alive) {
    const barrier = environment(w, until),
      light = w.light
    const dt = w.stepUntil(barrier)
    exposure[light] += dt
    if (a.mech.strike) strikes[light] += dt
    if (t.air.total > events.length) events.push(t.activeFlight ?? t.events.at(-1))
    assert.equal(events.length, t.air.total)
    if (w.ms % 300000 === 0) trace.push(sample(w))
  }
}
async function atomic(path, bytes) {
  await writeFile(path + '.part', bytes)
  await rename(path + '.part', path)
}
async function load(path) {
  try {
    return await readFile(path)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
async function run(spec) {
  const file = join(out.pathname, spec.id + '.json')
  const tag = version + spec.id
  const checkpoint = join(tmpdir(), 'antenna-' + tag + '.v8.gz')
  const done = await load(file)
  if (done) {
    assert.equal(JSON.parse(done).version, version)
    return
  }
  const stored = await load(checkpoint)
  const ex = stored
    ? restoreTree(stored, () => build(spec), tag)
    : { ...build(spec), cpu: 0, seconds: 0, peakKiB: 0, restores: [], first: new Date().toISOString() }
  const { w } = ex,
    a = w.flies[0],
    t = a.thorax
  if (stored) ex.restores.push({ ms: w.ms, at: new Date().toISOString() })
  while (w.ms < end && a.alive) {
    const us = process.cpuUsage(),
      at = performance.now()
    advance(ex, Math.min(w.ms + 1800000, end))
    const cost = process.cpuUsage(us)
    ex.cpu += (cost.user + cost.system) * 1e-6
    ex.seconds += (performance.now() - at) * 0.001
    ex.peakKiB = Math.max(ex.peakKiB, process.resourceUsage().maxRSS)
    if (w.ms < end && a.alive) await atomic(checkpoint, saveTree(ex, tag))
    console.log(spec.id, w.ms / 3600000, a.e.toFixed(4), t.air.total, t.antennaMS, t.changedMS, ex.peakKiB)
  }
  if (ex.trace.at(-1).second !== w.t) ex.trace.push(sample(w))
  const final = summary(w)
  const { w: world, ...record } = ex
  assert.equal(ex.events.filter((e) => e.touch !== null).length, t.landed)
  await atomic(
    file,
    JSON.stringify({
      ...record,
      id: spec.id,
      version,
      final,
      grade: grade(final),
      antennaMS: t.antennaMS,
      changedMS: t.changedMS,
      terminal: new Date().toISOString(),
    }) + '\n',
  )
}
async function check(spec) {
  const x = build(spec),
    y = build(spec, true)
  const a = x.w.flies[0],
    b = y.w.flies[0]
  for (const f of [a, b]) {
    f.x = x.w.limits.x - 0.7
    f.yaw = 0
  }
  const meter = extend(y.w, config)
  advance(x, 5000)
  advance(y, 5000)
  assert.ok(meter.changed > 0)
  const z = restoreTree(saveTree(x, version), () => build(spec), version)
  for (const q of [x, y, z]) advance(q, 12000)
  for (const q of [x, z]) {
    assert.deepEqual(summary(q.w), summary(y.w))
    assert.deepEqual(sample(q.w), sample(y.w))
    assert.deepEqual(q.events, y.events)
    assert.equal(q.w.flies[0].thorax.changedMS, meter.changed)
    assert.equal(q.w.flies[0].thorax.antennaMS, meter.antenna)
  }
  console.log(spec.id, meter.changed, 'ms verified')
}
const args = process.argv.slice(2)
assert.ok(args.length)
if (args.includes('--check')) for (const spec of origin.crossing) await check(spec)
else {
  await mkdir(out, { recursive: true })
  for (const id of args) {
    const spec = origin.crossing.find((q) => q.id === id)
    assert.ok(spec)
    await run(spec)
  }
}
