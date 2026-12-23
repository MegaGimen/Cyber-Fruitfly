import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises'
import { join, relative, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { preparation } from './install.mjs'
import { development } from '../habitat/layout.mjs'
import { environment, sample, summary, H } from '../habitat/daily.mjs'
import { grade } from '../habitat/grades.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
import { resolveDependencies } from './lock.mjs'
import lock from './registration.json' with { type: 'json' }
import { scene, tag } from './layout.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const dest = join(root, 'results/survival3')
const sha = (v) => createHash('sha256').update(v).digest('hex')
const copy = (v) => JSON.parse(JSON.stringify(v))
const hour = H * 1000,
  end = 48 * hour
const read = async (path) => JSON.parse(await readFile(path))
async function atomic(path, data) {
  const file = path + '.' + process.pid + '.part'
  await writeFile(file, data)
  await rename(file, path)
}
function conditions() {
  let items = []
  for (const i of [1, 2, 3]) {
    for (const mode of ['noFood', 'noWater', 'sweetOnly'])
      items.push({ id: i + '-01-' + mode, cfg: scene(i, 1, mode), hours: 48 })
  }
  // Interleave layouts to make long computations equally visible.
  for (let k = 1; k <= 10; k++)
    for (const i of [1, 2, 3])
      items.push({ id: i + '-' + String(k).padStart(2, '0') + '-normal', cfg: scene(i, k), hours: 48 })
  for (const i of [1, 2, 3]) items.push({ id: i + '-11-shared', cfg: scene(i, 11, 'shared'), hours: 48 })
  return items
}
function audit(items) {
  const solo = items.filter((x) => x.cfg.control === 'normal')
  assert.equal(new Set(solo.map((x) => x.cfg.seed)).size, 30)
  for (const item of items) {
    const v = item.cfg
    const f = structuredClone(v.food)
    const check = () => {
      for (const x of [...f, ...v.flies]) {
        const radius = x.r ?? 0.86
        assert.ok(Math.abs(x.x) + radius <= 52 && Math.abs(x.y) + radius <= 32)
        for (const b of v.boxes) {
          const dx = Math.max(0, x.x - b.right, b.left - x.x),
            dy = Math.max(0, x.y - b.top, b.bottom - x.y)
          assert.ok(Math.hypot(dx, dy) > radius, 'intersecting stage ' + item.id)
        }
      }
      for (let a = 1; a < f.length; a++)
        for (let b = 0; b < a; b++) {
          if (f[a].amount && f[b].amount)
            assert.ok(Math.hypot(f[a].x - f[b].x, f[a].y - f[b].y) > f[a].r + f[b].r)
        }
    }
    check()
    for (const event of v.events) {
      if (event.type === 'move') Object.assign(f[event.index], { x: event.x, y: event.y })
      if (event.type === 'remove') f[event.index].amount = 0
      check()
    }
  }
}
export async function manifest() {
  assert.deepEqual(await resolveDependencies(), lock)
  const sources = {}
  for (const f of [
    'survival3/PLAN.md',
    'results/survival3/initial-negative-zero.json',
    'survival3/trial.mjs',
    'survival3/layout.mjs',
    'wake/registration.json',
    'dimming/half.mjs',
    'night/extended.mjs',
  ])
    sources[f] = sha(await readFile(join(root, f)))
  // Seal the executed static import graph, including JSON projections,
  // plus the previous scorer and relevant protocol references.
  const seen = new Set()
  async function visit(name) {
    if (seen.has(name)) return
    assert.ok(!name.startsWith('..') && !name.startsWith('/'))
    seen.add(name)
    const url = join(root, name)
    const raw = await readFile(url)
    sources[name] = sha(raw)
    if (!name.endsWith('.mjs')) return
    for (const link of raw.toString().matchAll(/(?:from\s*|import\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
      await visit(relative(root, resolve(dirname(url), link[1])))
    }
  }
  for (const root0 of [
    'survival3/trial.mjs',
    'tools/verify_life.mjs',
    'survival2/report.mjs',
    'survival2/PLAN.md',
    'moisture/PLAN.md',
    'visceral/PLAN.md',
    'results/homeostasis/PLAN.md',
    'habitat/PROTOCOL.md',
    'results/survival2/frozen.json',
    'results/cohort/frozen.json',
  ]) {
    await visit(root0)
  }
  for (const key of [
    'endocrine/brain.mjs',
    'endocrine/feeding.mjs',
    'visceral/female.json',
    'moisture/channels.json',
    'motor/periphery.mjs',
    'habitat/grades.mjs',
  ])
    assert.ok(sources[key], key)
  const cases = conditions()
  audit(cases)
  assert.deepEqual(cases, (await read(join(dest, 'initial-negative-zero.json'))).cases)
  const base = await read(join(root, 'results/cohort/frozen.json'))
  const second = await read(join(root, 'results/survival2/frozen.json'))
  const ids = new Set([...base.cases, ...second.cases].map((q) => q.cfg.seed))
  for (const q of cases) assert.ok(!ids.has(q.cfg.seed))
  const header = { sources, tag, dependency: lock, node: process.version, cases }
  return { ...header, revision: sha(JSON.stringify(header)) }
}
function build(cfg) {
  const w = preparation(cfg)
  return { w, trace: [copy(sample(w))], book: w.flies.map(() => ({ events: [], exposure: [0, 0] })) }
}
function advance(state, until) {
  const { w, book, trace } = state
  while (w.ms < until && w.flies.some((a) => a.alive)) {
    const target = environment(w, until),
      light = w.light
    const mask = +w.flies[0].alive + 2 * (w.flies[1]?.alive ? 1 : 0)
    const dt = w.stepUntil(target)
    for (let j = 0; j < w.flies.length; j++) {
      if (!(mask & (1 << j))) continue
      const b = book[j],
        a = w.flies[j],
        t = a.thorax
      b.exposure[light] += dt
      if (t.air.total !== b.events.length) {
        assert.equal(t.air.total, b.events.length + 1)
        const e = t.activeFlight ?? t.events.at(-1)
        b.events.push({ event: e, confirmed: w.ms, light, span: 0, tail: [], nearTop: 0, nearSide: 0 })
        b.from = null
      }
      const z = b.events.at(-1)
      if (!z || z.closed) continue
      const roof = w.limits.z - a.z,
        rim = Math.min(w.limits.x - Math.abs(a.x), w.limits.y - Math.abs(a.y))
      if (!a.physical.support) {
        if (roof <= 4) z.nearTop += dt
        if (rim <= 4) z.nearSide += dt
        if (w.ms % 100 === 0) {
          if (t.air.airborne && !a.mech.strike && Math.min(a.mech.clearance, roof, rim) > 4) {
            b.from ??= w.ms
            z.span = Math.max(z.span, w.ms - b.from)
          } else b.from = null
          z.tail.push([w.ms, +a.vz.toFixed(6)])
          if (z.tail.length > 7) z.tail.shift()
        }
      }
      if (z.event.touch !== null) {
        assert.ok(a.physical.support)
        assert.equal(b.events.length, t.landed)
        z.tail = z.tail.filter((v) => w.ms - v[0] <= 600)
        z.closed = w.ms
      }
    }
    if (w.ms % 300000 === 0) trace.push(copy(sample(w)))
  }
}
function verify(state) {
  const { w, book } = state
  for (const [i, a] of w.flies.entries()) {
    assert.equal(a.brain.feeding.aqueous.digest, a.digest)
    assert.equal(a.brain.feeding.aqueous.glu, 0)
    assert.equal(a.brain.environment.moisture.projection, null)
    assert.ok(Number.isFinite(a.brain.environment.moisture.contrast))
    assert.equal(a.brain.wings.source, a.thorax)
    assert.equal(a.thorax.brightness.env, w)
    assert.equal(a.brain.environment.flight.constructor.name, 'HalfInput')
    assert.equal(a.thorax.air.total, book[i].events.length)
    if (a.thorax.activeFlight) assert.equal(book[i].events.at(-1).event, a.thorax.activeFlight)
  }
  assert.ok(w.maxError < 1e-5)
}
const localRoot = process.env.CYBER_V3_STORE ?? join(tmpdir(), 'cyber-v3')
const jsonPath = (id) => join(dest, id + '.json')
async function trial(q, revision) {
  const signature = sha(JSON.stringify([revision, q]))
  const path = jsonPath(q.id)
  const local = join(localRoot, signature)
  const head = join(local, 'state.json')
  await mkdir(local, { recursive: true, mode: 0o700 })
  try {
    const result = await read(path)
    assert.equal(result.signature, signature)
    assert.equal(result.status, 'finished')
    console.log(q.id, 'finished earlier')
    return
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  let previous
  try {
    previous = await read(head)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const first = previous?.first ?? new Date().toISOString()
  const restores = previous?.restores ?? []
  let x
  if (previous) {
    x = restoreTree(await readFile(join(local, previous.name)), () => build(q.cfg), signature)
    assert.equal(previous.ms, x.w.ms)
    assert.deepEqual(previous.latest, copy(sample(x.w)))
    restores.push({ ms: x.w.ms, at: new Date().toISOString() })
  } else x = build(q.cfg)
  verify(x)
  const { w } = x
  const init = performance.now(),
    cpu = process.cpuUsage()
  function stats() {
    const usage = process.cpuUsage(cpu)
    return {
      id: q.id,
      ms: w.ms,
      signature,
      revision,
      first,
      restores,
      seconds: (previous?.seconds ?? 0) + (performance.now() - init) / 1000,
      cpu: (previous?.cpu ?? 0) + (usage.user + usage.system) / 1e6,
      peakKiB: Math.max(previous?.peakKiB ?? 0, process.resourceUsage().maxRSS),
    }
  }
  let old = previous?.name
  try {
    while (w.ms < end && w.flies.some((a) => a.alive)) {
      advance(x, Math.min(w.ms + hour, end))
      verify(x)
      const vals = stats()
      if (w.ms < end && w.flies.some((a) => a.alive)) {
        const name = w.ms + '.v8.gz'
        await atomic(join(local, name), saveTree(x, signature))
        await atomic(head, JSON.stringify({ ...vals, name, latest: sample(w) }) + '\n')
        if (old && old !== name) await rm(join(local, old), { force: true })
        old = name
      }
      console.log(
        q.id,
        w.ms / hour,
        w.flies
          .map((a) => [a.e.toFixed(3), a.thermal.water.toFixed(3), a.thorax.air.total].join('/'))
          .join(' '),
        vals.cpu.toFixed(1),
        vals.peakKiB,
      )
    }
  } catch (e) {
    await atomic(
      path,
      JSON.stringify({ ...stats(), status: 'invalid', error: e.stack, trace: x.trace }) + '\n',
    )
    throw e
  }
  if (x.trace.at(-1).second !== w.t) x.trace.push(copy(sample(w)))
  const final = summary(w)
  const result = {
    ...stats(),
    status: 'finished',
    terminal: new Date().toISOString(),
    cfg: q.cfg,
    trace: x.trace,
    book: x.book,
    grade: grade(final),
    final,
  }
  await atomic(path, JSON.stringify(result) + '\n')
  console.log(
    q.id,
    'finished',
    result.grade.map((g) => g.success),
  )
}
async function check(revision) {
  for (const arm of ['normal', 'shared']) {
    const cfg = development(119531, 'normal')
    if (arm === 'shared') cfg.flies.push({ ...cfg.flies[0], x: 7, y: -6 })
    const x = build(cfg)
    advance(x, 5000)
    assert.ok(x.w.flies.every((a) => a.brain.environment.moisture.ir68 > 0))
    const y = restoreTree(saveTree(x, revision), () => build(cfg), revision)
    verify(y)
    advance(x, 10000)
    advance(y, 10000)
    verify(x)
    verify(y)
    assert.deepEqual(x.book, y.book)
    assert.deepEqual(sample(x.w), sample(y.w))
    assert.deepEqual(summary(x.w), summary(y.w))
    for (const [i, a] of x.w.flies.entries()) {
      const b = y.w.flies[i]
      assert.deepEqual(a.brain.feeding.aqueous, b.brain.feeding.aqueous)
      assert.deepEqual(a.brain.environment.moisture, b.brain.environment.moisture)
    }
    console.log(arm, 'restart verified', x.w.steps)
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...ids] = process.argv.slice(2)
  const meta = await manifest()
  if (mode === '--files') {
    console.log(JSON.stringify(Object.keys(meta.sources)))
    process.exit(0)
  }
  const path = jsonPath('frozen')
  if (mode === '--check') await check(meta.revision)
  else if (mode === '--freeze') {
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
    assert.equal(git('status', '--porcelain', '--', ...Object.keys(meta.sources)), '')
    const record = { ...meta, commit: git('rev-parse', 'HEAD'), created: new Date().toISOString() }
    await mkdir(dest, { recursive: true })
    await writeFile(path, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' })
    console.log(record.commit, meta.revision, meta.cases.length)
  } else {
    const { commit, created, ...prior } = await read(path)
    assert.deepEqual(meta, prior)
    assert.equal(mode, '--run')
    assert.ok(
      ids.length &&
        ids.every((id) => meta.cases.some((q) => q.id === id)) &&
        new Set(ids).size === ids.length,
    )
    for (const id of ids)
      await trial(
        meta.cases.find((q) => q.id === id),
        meta.revision,
      )
  }
}
