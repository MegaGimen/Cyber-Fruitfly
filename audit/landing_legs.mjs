// Both disk paths are fixed at construction. Neither the second approach
// nor any intervention waits for flight or observes the fly's direction.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [repo, out, mode = 'short'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { diskLab } = await load('radial/disk')
const { skinPose } = await load('unified/skin_pose')
const { mean, types, leg } = await load('motor/connect')
const sha = () => createHash('sha256')
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  mode,
  complete: false,
  arms: {},
  scope:
    'Free fly. One elevated contracting distance at 20 ms r/v and another object fixed at initialization. Late measurements start at 900 ms in all arms. Because the eye can move the second disk need not appear frontal or cause a real landing. No flight command.',
}
assert.ok(!d.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max, abs, hypot } = Math
const channels = ['Ti extensor MN', 'Ti flexor MN', 'Ta levator MN', 'Ta depressor MN']
const motor = Array.from({ length: 6 }, (_, k) =>
  channels.map((name) => types.legMN.flatMap((x, i) => (x === name && leg.legMN[i] === k ? [i] : []))),
)
function run(name, az = 0, cut = {}, fixed = false) {
  const cfg = diskLab({ rv: 20 })
  const b = diskLab({ rv: 40, az, el: 0 }).disks[0]
  const start = hypot(b.x, b.y, b.z)
  const ratio = (start - b.v) / start
  for (const k of ['x', 'y', 'z']) b[k] *= ratio
  if (fixed) b.v = 0
  cfg.disks.push(b)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0],
    f = a.brain.wings,
    l = a.brain.legs,
    t = a.thorax,
    q = a.thirstCandidate.legPosture
  const r = {
    name,
    cut,
    disks: cfg.disks,
    peak: {},
    late: {},
    first: {},
    meanExtension: [0, 0, 0, 0, 0, 0],
    maxError: 0,
    error: {},
    frames: [],
  }
  const h = sha(),
    state = sha(),
    body = sha(),
    legState = sha()
  const test = (k, u, v) => (r.error[k] = max(r.error[k] ?? 0, abs(u - v)))
  const ticks = mode === 'short' ? 200 : 500
  r.ticks = ticks
  let samples = 0
  for (let i = 0; i < ticks; i++) {
    w.step()
    const p = skinPose(a)
    const v = {
      ms: w.ms,
      land: mean(f.land),
      landMax: max(...f.land),
      upper: mean(f.raise),
      long: mean(f.long),
      post: max(...l.posture),
      ext: mean(l.extension),
      flex: t.flex,
      left: l.lean[0],
      right: l.lean[1],
      lean: max(...l.lean.map(abs)),
      bodySupport: a.mech.foot,
      clawL: a.mech.stance.contact[0],
      clawR: a.mech.stance.contact[1],
      dxL: a.mech.stance.depth[0],
      dxR: a.mech.stance.depth[1],
      jump: a.mech.stance.impulse,
      stroke: a.body.stroke,
      x: a.x,
      y: a.y,
      z: a.z,
      yaw: a.yaw,
      direct: max(...q.landDirect),
      indirect: max(...q.landPre),
      pose: max(...q.postureDirect),
      mn: max(...l.mn),
      flights: t.air.total,
    }
    if (!q.legacy) {
      test('singleMotor', q.motorSteps, 2 * (i + 1))
      test('legacyOutput', max(...l.landing.map(abs), ...l.postureMN.map(abs)), 0)
      for (let k = 0; k < 6; k++) {
        const [e, o, u, n] = motor[k].map((slots) =>
          slots.length ? slots.reduce((s, j) => s + l.mn[j], 0) / (slots.length * 60) : 0,
        )
        const x = max(0, motor[k][2].length ? (e - o + u - n) / 2 : e - o)
        test('liveExtension', x, l.extension[k])
      }
      test('thoraxExtension', t.extension, mean(l.extension))
    }
    if (w.ms >= 900) {
      samples++
      for (let j = 0; j < 6; j++) r.meanExtension[j] += l.extension[j]
    }
    const row = Object.values(v)
    assert.ok(row.every(Number.isFinite))
    r.columns ??= Object.keys(v)
    if (i % 10 === 0 || i === ticks - 1) r.frames.push(row.map((n) => +n.toPrecision(8)))
    for (const [k, x] of Object.entries(v)) {
      r.peak[k] = max(r.peak[k] ?? -Infinity, x)
      if (w.ms >= 900) r.late[k] = max(r.late[k] ?? -Infinity, x)
      if (x > 0) r.first[k] ??= w.ms
    }
    r.maxError = max(r.maxError, w.maxError)
    h.update(JSON.stringify(row))
    state.update(JSON.stringify([w.ms, ...f.land, ...f.long, ...l.posture, ...l.pre]))
    legState.update(Buffer.from(l.mn.buffer, l.mn.byteOffset, l.mn.byteLength))
    body.update(JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw, ...l.extension, ...l.lean, ...p.t2]))
  }
  r.meanExtension = r.meanExtension.map((y) => y / samples)
  r.digest = h.digest('hex')
  r.upstream = state.digest('hex')
  r.motor = legState.digest('hex')
  r.body = body.digest('hex')
  r.integrity = r.maxError < 1e-5 && Object.values(r.error).every((x) => Number.isFinite(x) && x < 1e-10)
  return r
}
const trials = [
  ['firstOnly', 0, {}, true],
  ['front'],
  ['lateral', 90],
  ['noDescent', 0, { noLegDescent: true }],
  ['directOnly', 0, { noLandingPre: true }],
  ['indirectOnly', 0, { noLandingDirect: true }],
  ['noPosture', 0, { posture: true }],
  ['noMotors', 0, { legMN: true }],
  ['legacy', 0, { oldLegPools: true }],
  ['reconnected'],
]
const A = d.arms
for (const args of trials) {
  const r = (A[args[0]] = run(...args))
  console.log(
    r.name,
    r.integrity,
    r.late.land.toFixed(5),
    r.late.ext.toFixed(5),
    r.peak.z.toFixed(3),
    r.peak.flights,
  )
  if (!r.integrity) console.log(r.error)
  save()
  global.gc?.()
}
d.checks = {
  clean: clean() && git('rev-parse', 'HEAD') === d.gitHead,
  measured: Object.values(A).every((r) => r.integrity),
  descent:
    A.front.peak.direct > 0 &&
    A.front.peak.indirect > 0 &&
    !A.noDescent.peak.direct &&
    !A.noDescent.peak.indirect,
  source: A.noDescent.peak.land > 0,
  posture: A.front.peak.pose > 0 && A.noPosture.peak.pose === 0,
  disconnected: A.noMotors.peak.mn === 0 && A.noMotors.peak.ext === 0 && A.noMotors.peak.lean === 0,
  separate:
    A.directOnly.peak.indirect === 0 &&
    A.indirectOnly.peak.direct === 0 &&
    A.directOnly.motor !== A.indirectOnly.motor,
  muscle: A.front.motor !== A.noDescent.motor && A.front.body !== A.noDescent.body,
  replay: ['digest', 'body', 'upstream', 'motor'].every((k) => A.front[k] === A.reconnected[k]),
}
d.outcome = {
  flight: A.front.peak.flights > 0,
  moreExtension: A.front.late.ext > A.firstOnly.late.ext,
  moreDN: A.front.late.land > A.firstOnly.late.land,
  renewedContactAfterFlight:
    !!A.front.peak.flights && A.front.late.bodySupport > 0 && A.front.first.flights < 900,
}
d.complete = true
d.allPassed = Object.values(d.checks).every(Boolean)
save()
console.log(d.checks, d.outcome)
if (!d.allPassed) process.exitCode = 1
