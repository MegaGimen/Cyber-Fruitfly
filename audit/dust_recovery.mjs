// Paired, read-only diagnosis. Load each checkpoint with its ORIGINAL
// code and verified tag. Only after loading can an intervention substitute
// the repaired motor-current partition. Neither trial writes a continuation.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const [folder, old, patch, mode, out] = process.argv.slice(2)
assert.ok(
  out && ['early', 'scheduled'].includes(mode),
  'CHECKPOINT ORIGINAL_TREE REPAIRED_TREE early|scheduled OUTPUT',
)
const h = JSON.parse(readFileSync(join(folder, 'state.json')))
const bytes = readFileSync(join(folder, h.name))
const git = (dir, ...argv) => execFileSync('git', ['-C', dir, ...argv], { encoding: 'utf8' }).trim()
const digest = (b) => createHash('sha256').update(b).digest('hex')
const root = git(old, 'rev-parse', 'HEAD')
assert.equal(git(old, 'rev-parse', '--short', 'HEAD'), h.gitHead)
assert.equal(h.compat.node, process.versions.node)
assert.equal(digest(readFileSync(join(old, 'thirst_circuit/candidate.mjs'))), h.compat.candidateSha256)
for (const dir of [old, patch]) {
  assert.equal(git(dir, 'status', '--porcelain', '--', 'thirst_circuit', 'unified', 'motor', 'habitat'), '')
  for (const relative of [
    'thirst_circuit/circuit.json',
    'motor/projections.json',
    'motor/grooming.json',
    'motor/thoracic-groom.json',
    'thirst_circuit/engagement.mjs',
    'habitat/cleaning.mjs',
  ])
    assert.ok(readFileSync(join(old, relative)).equals(readFileSync(join(dir, relative))), relative)
}
const load = (tree, path) => import(pathToFileURL(resolve(tree, path)).href)
await load(old, 'unified/native_node.mjs')
const { CandidateRoom } = await load(old, 'thirst_circuit/candidate.mjs')
const { restoreCandidate } = await load(old, 'thirst_circuit/checkpoint.mjs')
const { scene } = await load(old, 'survival3/layout.mjs')
const { bindSegmental } = await load(patch, 'thirst_circuit/segmental.mjs')
const { gain, leg } = await load(old, 'motor/connect.mjs')
const { forePositions } = await load(old, 'thirst_circuit/engagement.mjs')
const json = (file) => JSON.parse(readFileSync(join(old, file)))
const front = json('motor/grooming.json').groups.motor,
  back = json('motor/thoracic-groom.json').groups.motor
const legs = json('motor/projections.json')
const identity = legs.groups.legMN.map((v, i) => ({
  i,
  body: legs.cells[v][0],
  leg: leg.legMN[i],
  front: front.indexOf(v),
  back: back.indexOf(v),
  fore: forePositions.indexOf(i),
}))
const report = {
  source: root,
  repaired: git(patch, 'rev-parse', 'HEAD'),
  driver: git('.', 'rev-parse', 'HEAD'),
  mode,
  startMS: h.ms,
  sourceSha: digest(bytes),
  purpose: 'Same verified state. This is a diagnostic pair, not additional survival time.',
}
const finite = (xs) => xs.every(Number.isFinite)
const run = (patched) => {
  const factory = () => ({ w: new CandidateRoom(scene(1, 1, h.mode)), meta: {} })
  const { w, meta } = restoreCandidate(bytes, factory, h.tag)
  assert.equal(w.ms, h.ms)
  assert.equal(meta.compatTag, h.tag)
  const a = w.flies[0],
    l = a.brain.legs,
    g = a.clean.care,
    n = a.clean.back,
    z = a.reproductive.engagement.terminal
  if (patched) bindSegmental(a)
  const samples = [],
    extremes = []
  let attempts = 0,
    first = null
  const motor = l.motor
  l.motor = function (cut) {
    motor(cut)
    if (!a.clean.active) return
    for (const o of identity) {
      const { i, fore, front, back } = o
      const pool = front >= 0 ? g : n,
        j = front >= 0 ? front : back
      const gait = (l.mIn[i] * gain.legMN[i]) / 110
      const reach = fore >= 0 ? (z.fore[fore] * 35 * gain.legMN[i]) / 110 : 0
      const wipe = j < 0 ? 0 : pool.buf.motor[j] * 60
      const denominator = Math.max(0, gait) + Math.max(0, reach) + Math.max(0, wipe)
      if (denominator > 0 && !Number.isFinite(l.mn[i] / denominator)) {
        attempts++
        first ??= w.ms
        if (extremes.length < 6)
          extremes.push({
            ms: w.ms,
            ...o,
            gait,
            reach,
            wipe,
            denominator,
            rate: l.mn[i],
            cleanOutput: j < 0 ? null : String(pool.motor[j]),
          })
      }
    }
  }
  const event = mode === 'scheduled' ? 600000 : w.ms
  if (mode === 'early') a.clean.add([0.85, 0, 0.65])
  assert.ok(event >= w.ms && event - w.ms <= 36000)
  const end = event + 2000
  let error = null
  try {
    while (w.ms < end) {
      w.step()
      assert.ok(
        finite([
          a.x,
          a.y,
          a.z,
          a.yaw,
          a.e,
          a.thermal.water,
          g.strength,
          g.level,
          ...g.load,
          ...n.level,
          ...n.efferent,
          ...z.foreForce,
        ]) &&
          finite(l.mn) &&
          finite(g.motor) &&
          finite(n.motor) &&
          finite(a.thirstCandidate.circuit.v),
        'nonfinite state',
      )
      if (w.ms % 250 === 0 || Math.abs(w.ms - event) <= 60)
        samples.push([w.ms, a.x, a.y, a.z, g.level, ...g.load, ...n.level, a.clean.head, ...n.load])
    }
  } catch (e) {
    error = e.message
  }
  return { patched, end: w.ms, maxError: w.maxError, first, attempts, error, extremes, samples }
}
report.original = run(false)
globalThis.gc?.()
report.repair = run(true)
const a = report.original,
  b = report.repair
report.allPassed =
  !!a.error &&
  a.first !== null &&
  !b.error &&
  b.first === a.first &&
  b.maxError < 1e-5 &&
  b.samples.some((r) => r[4] > 0) &&
  b.samples.length > a.samples.length
writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
console.log('dust', mode, a.error, a.first, 'repaired', b.error, b.end, b.attempts, report.allPassed)
assert.ok(report.allPassed)
