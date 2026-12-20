// A new, version-bound cohort. This never reads a registered outcome or
// the state of another fly. The observer is stored outside the world.
import { scene } from '../habitat/layout.mjs'
import { Habitat } from '../habitat/world.mjs'
import { environment, sample, summary, H } from '../habitat/daily.mjs'
import { grade } from '../habitat/grades.mjs'
import { daytime } from '../physiology/sleep.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { signature } from './validation.mjs'
import { opponent } from './model/opponent.mjs'
import first from './freeze.json' with { type: 'json' }
import floor from '../wake/registration.json' with { type: 'json' }
import { seal } from '../wake/validate.mjs'
import { install as installPressure } from '../wake/field.mjs'
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const { min, max, abs } = Math
const r = (x) => +x.toFixed(6)
const hour = H * 1000,
  end = 48 * hour
const sha = (x) => createHash('sha256').update(x).digest('hex')
const code = sha(await readFile(new URL('./extended.mjs', import.meta.url)))
const floorTest = process.argv.includes('--floor')
const locked = floorTest ? { ...floor, params: floor.parameters, crossing: first.crossing } : first
if (floorTest) assert.deepEqual(floor, await seal())
else assert.deepEqual(locked.hashes, await signature())
const assemble = floorTest ? installPressure : opponent
const idOf = (spec) => sha(JSON.stringify([locked.tag, locked.hashes, locked.params, code, spec]))
function build(spec) {
  const w = assemble(new Habitat(structuredClone(spec.cfg)), locked.params)
  return {
    w,
    book: {
      trace: [sample(w)],
      events: [],

      starts: 0,
      landed: 0,
      active: null,
      lastTop: 0,
      extent: [0, 0],

      stats: [0, 0],

      held: 0,
      high: 0,
    },
  }
}
function advance(ex, until) {
  const { w, book: b } = ex
  const a = w.flies[0],
    t = a.thorax
  while (w.ms < until && a.alive) {
    const barrier = environment(w, until)
    const light = w.light
    const dt = w.stepUntil(barrier)
    b.stats[light] += dt
    if (w.ms % 300000 === 0) b.trace.push(sample(w))
    // Resolve a start's actual time independently of the confirmation
    // latency of the aerodynamic criterion. The light schedule is external.
    if (t.air.total !== b.starts) {
      assert.equal(b.starts + 1, t.air.total)
      assert.equal(b.active, null)
      const e = t.activeFlight ?? t.events.at(-1)
      const at = e.start
      b.active = {
        start: at,
        startLight: daytime(max(0, at - 0.001)),
        confirm: w.t,
        confirmedIn: light,
        nearest: Infinity,
        nearRoof: 0,
        tail: [],
        maxForce: 0,
        aboveWeight: 0,
        activeSamples: 0,
        clearSince: null,
        span: 0,
      }
      b.events.push(b.active)
      ++b.starts
    }
    const c = b.active
    if (c) {
      c.nearest = min(c.nearest, w.limits.x - abs(a.x), w.limits.y - abs(a.y))
      c.maxForce = max(c.maxForce, a.mech.wingForce)
      if (a.z > w.limits.z - 0.25) c.nearRoof += dt
      if (a.vz < 0 && a.mech.wingForce > 0.98462147 * 9.81 && !a.physical.support) c.aboveWeight += dt
      if (w.ms % 100 === 0 && !a.physical.support) {
        c.activeSamples++
        if (
          t.air.airborne &&
          min(a.mech.clearance, w.limits.x - abs(a.x), w.limits.y - abs(a.y), w.limits.z - a.z) > 4 &&
          !a.mech.strike
        ) {
          c.clearSince ??= w.ms
          c.span = max(c.span, w.ms - c.clearSince)
        } else c.clearSince = null
        c.tail.push([w.ms, r(a.vz), r(a.mech.wingForce), r(t.flex)])
        if (c.tail.length > 7) c.tail.shift()
      }
      if (t.landed > b.landed) {
        assert.equal(t.landed, b.landed + 1)
        const e = t.events.at(-1)
        assert.ok(e.touch !== null && e.start === c.start)
        c.touchLight = light
        c.top = t.ceilingHits - b.lastTop
        c.episode = { ...e }
        delete c.clearSince
        c.tail = c.tail.filter((v) => w.ms - v[0] <= 600)
        b.lastTop = t.ceilingHits
        b.landed++
        b.active = null
      }
    }
    if (a.z >= w.limits.z - 1e-6) b.extent[light] += dt
    b.held = a.mech.strike ? b.held + dt : 0
    b.high = max(b.high, b.held)
  }
}
function restart(ex, spec) {
  const h = idOf(spec)
  return restoreTree(saveTree(ex, h), () => build(spec), h)
}
async function atomic(path, raw) {
  const next = path + '.part'
  await writeFile(next, raw)
  await rename(next, path)
}
async function load(path) {
  try {
    return JSON.parse(await readFile(path))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e
  }
}
async function run(spec) {
  const hash = idOf(spec)
  const dir = new URL('../results/night/' + locked.tag + '/days/', import.meta.url)
  const local = join(tmpdir(), 'cf-eval-' + hash.slice(0, 16))
  await mkdir(dir, { recursive: true })
  await mkdir(local, { recursive: true, mode: 0o700 })
  const out = join(dir.pathname, spec.id + '.json')
  const status = join(local, 'latest.json')
  const finished = await load(out)
  if (finished) {
    assert.equal(finished.hash, hash)
    console.log(spec.id, 'previous', finished.status)
    return
  }
  const old = await load(status)
  if (old) assert.equal(old.hash, hash)
  const start = new Date().toISOString(),
    from = performance.now(),
    cpu = process.cpuUsage()
  let previous = old?.state
  const ex = old ? restoreTree(await readFile(join(local, previous)), () => build(spec), hash) : build(spec)
  const { w, book: b } = ex
  if (old) assert.equal(w.ms, old.ms)
  const restores = [...(old?.restores ?? [])]
  if (old) restores.push({ ms: w.ms, at: start })
  const stats = () => {
    const used = process.cpuUsage(cpu)
    return {
      id: spec.id,
      hash,
      ms: w.ms,
      first: old?.first ?? start,
      restores,
      seconds: (old?.seconds ?? 0) + (performance.now() - from) / 1000,
      cpu: (old?.cpu ?? 0) + (used.user + used.system) * 1e-6,
      peakKiB: max(old?.peakKiB ?? 0, process.resourceUsage().maxRSS),
    }
  }
  const a = w.flies[0]
  let statusText = 'finished',
    error
  try {
    while (w.ms < end && a.alive) {
      const until = min(end, ((Math.floor(w.ms / (hour / 2)) + 1) * hour) / 2)
      advance(ex, until)
      if (w.ms < end && a.alive) {
        const state = String(w.ms) + '.v8.gz'
        await atomic(join(local, state), saveTree(ex, hash))
        await atomic(status, JSON.stringify({ ...stats(), state }) + '\n')
        if (previous && previous !== state) await rm(join(local, previous), { force: true })
        previous = state
      }
      console.log(
        spec.id,
        w.ms / hour,
        r(a.e),
        r(a.thermal.water),
        a.stats.foodMeals.filter((q) => q.nL >= 1).length,
        a.stats.waterMeals.filter((q) => q.nL >= 1).length,
        b.starts,
        b.landed,
        a.thorax.resolved,
        r(stats().cpu),
        stats().peakKiB,
      )
    }
  } catch (e) {
    statusText = 'invalid'
    error = String(e)
    process.exitCode = 1
  }
  if (b.trace.at(-1).second !== w.t) b.trace.push(sample(w))
  if (b.active) b.active.episode = { ...a.thorax.activeFlight }
  const final = summary(w)
  const result = {
    ...stats(),
    status: statusText,
    error,
    version: locked.tag,
    code,
    terminal: new Date().toISOString(),
    grade: grade(final),
    final,
    surface: a.mech.floorField ? { ...a.mech.floorField } : undefined,
    book: b,
  }
  await atomic(out, JSON.stringify(result) + '\n')
  console.log(spec.id, statusText, result.grade[0].success, result.grade[0].errors)
}
async function verify() {
  for (const spec of [1, 2, 3].map((i) => ({ id: 'check-' + i, cfg: scene(i, 1, 'normal') }))) {
    const ex = build(spec)
    advance(ex, 5000)
    const other = restart(ex, spec)
    advance(other, 12000)
    advance(ex, 12000)
    assert.deepEqual(other.book, ex.book)
    assert.deepEqual(sample(other.w), sample(ex.w))
    assert.deepEqual(summary(other.w), summary(ex.w))
    assert.equal(other.w.flies[0].thorax.brightness.env, other.w)
    assert.equal(other.w.flies[0].brain.wings.source, other.w.flies[0].thorax)
    assert.ok(other.w.flies[0].alive)
    console.log('Resumed', spec.id, ex.w.steps)
  }
}
const args = process.argv.slice(2).filter((v) => v !== '--floor')
if (args.includes('--check')) await verify()
else {
  assert.ok(args.length > 0)
  for (const id of args) {
    const spec = locked.crossing.find((q) => q.id === id)
    assert.ok(spec)
    await run(spec)
  }
}
