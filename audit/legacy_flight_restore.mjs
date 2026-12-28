// Diagnose the first-reference alias in the archived Phase 14 solver.
// Strictly read-only; no rewriting or merging of survival checkpoints.
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const [rootArg, output, ...dirs] = process.argv.slice(2)
assert.ok(rootArg && output && dirs.length)
const root = resolve(rootArg)
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const commit = git('rev-parse', 'HEAD')
assert.equal(commit, git('rev-parse', '524c0f7^{commit}'))
assert.equal(git('status', '--porcelain', '--untracked-files=no'), '')
const get = (f) => import(pathToFileURL(join(root, f)))
const { CandidateRoom } = await get('thirst_circuit/candidate.mjs')
const { restoreCandidate } = await get('thirst_circuit/checkpoint.mjs')
const { scene } = await get('survival3/layout.mjs')
const { setup } = await get('unified/scenes.mjs')
function inspect(dir) {
  const source = dir.endsWith('v8.gz')
  const head = source ? { tag: 'phase14-same-version-lineage' } : JSON.parse(readFileSync(join(dir, 'state.json')))
  const bytes = readFileSync(source ? dir : join(dir, head.file ?? head.name))
  const child = source || !!head.offspringGlobalId
  const make = () =>
    child
      ? { w: new CandidateRoom({ ...setup('nursery'), seed: 340171, brood: [] }) }
      : { w: new CandidateRoom(scene(1, 1, head.mode)), meta: {} }
  function observe(anchor) {
    const prepare = (a) => {
      if (anchor) a.brain.wings.ltct = a.brain.environment.flight
      return a
    }
    const s = restoreCandidate(
      bytes,
      () => {
        const base = make(),
          w = base.w
        for (const a of w.flies) prepare(a)
        if (child) {
          const create = w.emerge.bind(w)
          w.emerge = (p) => prepare(create(p))
        }
        return base
      },
      head.tag,
    )
    const w = s.w,
      a = w.flies[0],
      b = a.brain,
      e = b.environment,
      c = a.thirstCandidate.circuit,
      f = e.flight
    assert.equal(w.flies.length, 1)
    assert.equal(f, b.wings.ltct)
    const h = createHash('sha256'),
      full = createHash('sha256')
    const own = (x) => Object.keys(x).filter((k) => typeof x[k] === 'function')
    const hooks = [own(f), own(f.maintenance)]
    const input = f.afferents
    let calls = 0,
      violations = 0
    f.afferents = function (brain, sensor, cut) {
      calls++
      if (
        brain.food !== 0 ||
        e.janu !== 0 ||
        e.lal[0] !== c.lalOut[0] ||
        e.lal[1] !== c.lalOut[1] ||
        e.halt.some((v, i) => v !== (i < c.gng458Idx.length ? c.v[c.gng458Idx[i]] : c.gng458))
      )
        violations++
      return input.call(this, brain, sensor, cut)
    }
    const start = w.ms
    const track = (x) => full.update(Buffer.from(x.buffer, x.byteOffset, x.byteLength))
    for (let j = 0; j < 120; j++) {
      w.step()
      h.update(
        JSON.stringify([
          w.ms,
          a.x,
          a.y,
          a.z,
          a.yaw,
          a.e,
          a.thermal.water,
          a.stats.foodNL,
          a.stats.waterNL,
          b.mn,
          b.power,
          f.oa,
          f.evidence,
          f.output,
          a.body.stroke,
        ]),
      )
      for (const x of [
        c.v,
        c.vMean,
        b.legs.mn,
        b.wings.drive,
        f.oct,
        f.drive,
        f.upper,
        f.inhibit,
        f.maintenance.pam,
        f.maintenance.returned,
      ])
        track(x)
    }
    return { start, hooks, calls, violations, trajectory: h.digest('hex'), neural: full.digest('hex') }
  }
  const original = observe(false)
  globalThis.gc?.()
  const anchored = observe(true)
  const same = original.trajectory === anchored.trajectory && original.neural === anchored.neural
  return {
    mode: child ? 'F1' : head.mode,
    sourceSha256: createHash('sha256').update(bytes).digest('hex'),
    original,
    anchored,
    same,
  }
}
const report = { commit, node: process.versions.node, rows: [] }
for (const d of dirs) {
  globalThis.gc?.()
  const r = inspect(d)
  console.log(
    r.mode,
    r.original.start,
    'agreement',
    r.same,
    'violations',
    r.original.violations,
    r.anchored.violations,
    'callbacks',
    JSON.stringify([r.original.hooks, r.anchored.hooks]),
  )
  report.rows.push(r)
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
}
if (report.rows.some((r) => !r.same || r.anchored.calls !== 120 || r.anchored.violations !== 0))
  process.exitCode = 1
