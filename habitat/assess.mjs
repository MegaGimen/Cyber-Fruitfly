// Forward-only batch, one world in memory. The process takes a fixed
// set of case numbers. It can resume its own version-bound local checkpoints.
// Neither trial grades nor previous outcomes are fed into another world.
import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import assert from 'node:assert/strict'
import { Habitat } from './world.mjs'
import { freeze, resume, revision } from './checkpoint.mjs'
import { advance, sample, summary, H } from './daily.mjs'
import { scene, development, tag } from './layout.mjs'
import { grade } from './grades.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = join(root, 'results/cohort')
const hash = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex')
const revisionFile = join(out, 'frozen.json')
const args = process.argv.slice(2)
const phase = args.shift()
async function atomic(name, s) {
  const file = name + '.' + process.pid + '.tmp'
  await writeFile(file, s)
  await rename(file, name)
}
async function json(name) {
  try {
    return JSON.parse(await readFile(name, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e
  }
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
async function run({ id, cfg, hours }, preflight = false) {
  const path = join(out, id + '.json')
  const local = process.env.CYBER_ADULT_CHECKPOINTS ?? join(tmpdir(), 'adult-' + revision.slice(0, 12))
  await mkdir(local, { recursive: true, mode: 0o700 })
  const latest = await json(path)
  if (latest) {
    assert.equal(latest.revision, revision)
    assert.equal(latest.input, hash(cfg))
    if (latest.status !== 'running') {
      console.log(id, latest.status, 'already recorded')
      return
    }
  }
  const begin = performance.now(),
    used = process.cpuUsage()
  let trace = [],
    base = 0,
    priorCPU = 0,
    earliest = new Date().toISOString()
  let w = new Habitat(cfg)
  if (latest) {
    const buffer = await readFile(join(local, latest.checkpoint))
    w = resume(buffer, cfg)
    assert.equal(w.ms, latest.state.ms)
    trace = latest.trace
    base = latest.meta.seconds
    priorCPU = latest.meta.cpuSeconds
    earliest = latest.meta.earliest
  } else trace.push(sample(w))
  const report = { id, cfg, hours, revision, input: hash(cfg), node: process.version, trace }
  let old = latest?.checkpoint
  const put = async (status, error) => {
    const cpu = process.cpuUsage(used)
    const seconds = base + (performance.now() - begin) / 1000
    const cpuSeconds = priorCPU + (cpu.user + cpu.system) / 1e6
    const peakKiB = Math.max(process.resourceUsage().maxRSS, latest?.meta.peakKiB ?? 0)
    const state = summary(w)
    const meta = { earliest, seconds, cpuSeconds, peakKiB }
    let checkpoint
    if (status === 'running') {
      checkpoint = id + '.' + w.ms + '.v8.gz'
      const b = freeze(w)
      await atomic(join(local, checkpoint), b)
    }
    const result = { ...report, status, error, checkpoint, meta, state }
    if (status === 'finished' && hours >= 48) result.grade = grade(state, hours * H)
    await atomic(path, JSON.stringify(result) + '\n')
    if (old && old !== checkpoint) await rm(join(local, old), { force: true })
    old = checkpoint
    const a = state.flies[0]
    console.log(
      id,
      status,
      ...[
        w.t / H,
        a.e,
        a.water,
        a.meals,
        a.drinks,
        a.flights,
        a.monitor.maxHold,
        a.monitor.jammed,
        seconds,
        cpuSeconds,
        peakKiB,
      ].map((x) => +x.toFixed(3)),
      a.death ?? '',
    )
  }
  try {
    const final = hours * H
    while (w.t < final && w.flies.some((a) => a.alive)) {
      const next = Math.min(final, (Math.floor(w.ms / (H * 1000)) + 1) * H)
      advance(w, next, (s) => trace.push(s))
      if (preflight && w.t === H) {
        // Compare the entire decoded tree while the animal is active.
        const copy = resume(freeze(w), cfg)
        assert.ok(isDeepStrictEqual(copy, w))
      }
      if (w.t < final && w.flies.some((a) => a.alive)) await put('running')
    }
    if (trace.at(-1).second !== w.t) trace.push(sample(w))
    await put('finished')
  } catch (e) {
    await put('invalid', e.message)
    process.exitCode = 1
  }
}
await mkdir(out, { recursive: true })
if (phase === '--audit') {
  const items = conditions()
  audit(items)
  console.log(items.length, 'unique release cases including controls')
  const cfg = development(1129)
  const w = new Habitat(cfg)
  advance(w, 3)
  const twin = resume(freeze(w), cfg)
  assert.ok(isDeepStrictEqual(twin, w))
  advance(w, 5)
  advance(twin, 5)
  assert.ok(isDeepStrictEqual(twin, w))
  console.log('Full daily tree and checkpoint continuity checked')
} else if (phase === '--freeze') {
  const items = conditions()
  audit(items)
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  assert.equal(
    execFileSync(
      'git',
      [
        'status',
        '--porcelain',
        '--',
        'habitat',
        'motor',
        'learning',
        'ecology',
        'endocrine',
        'observe',
        'physiology',
      ],
      { cwd: root, encoding: 'utf8' },
    ).trim(),
    '',
  )
  const plan = {
    tag,
    revision,
    commit,
    node: process.version,
    created: new Date().toISOString(),
    cases: items,
  }
  await writeFile(revisionFile, JSON.stringify(plan, null, 2) + '\n', { flag: 'wx' })
  console.log('Frozen', tag, revision, commit, items.length)
} else if (phase === '--develop') {
  const arm = args[0] ?? 'normal',
    seed = Number(args[1] ?? 119531)
  assert.ok(['noFood', 'noWater', 'sweetOnly', 'normal'].includes(arm) && Number.isInteger(seed))
  const cfg = development(seed, arm)
  await run(
    {
      id: 'develop-' + seed + '-' + arm + '-' + revision.slice(0, 8),
      cfg,
      hours: arm === 'normal' ? 24.25 : 48,
    },
    true,
  )
} else if (phase === '--run') {
  const lock = await json(revisionFile)
  assert.ok(lock, 'Run --freeze once before the cohort')
  assert.equal(lock.revision, revision)
  assert.equal(lock.node, process.version)
  assert.deepEqual(lock.cases, conditions())
  const selected = new Set(args)
  assert.equal(selected.size, args.length)
  assert.ok(args.length && args.every((id) => lock.cases.some((x) => x.id === id)))
  for (const item of lock.cases) if (selected.has(item.id)) await run(item)
} else throw Error('Use --audit, --develop [arm] [seed], --freeze or --run case ...')
