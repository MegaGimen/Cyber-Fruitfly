// Four-arm matched comparison per lesion. The same sensory/motor history
// precedes the fork. The second moving disk has either a distant physical
// stop or a near stop. The interventions only disconnect projections.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [repo, out, level = '2'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { diskLab } = await load('radial/disk')
const { landingCells } = await load('thirst_circuit/landing_ensemble')
const sha = () => createHash('sha256')
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  level: +level,
  scope:
    'One fly. Second disk reaches its distant mechanical stop at 900 ms or continues moving to its near stop. Disconnect at 900 ms after checking the common prefix. T1 reach measured in the body frame over the last 1100 ms, with separate pre- and post-time windows. Maximal reach, not landing success.',
  complete: false,
  arms: {},
  effects: {},
}
assert.ok(!d.gitDirty)
const { max, min, abs, hypot, cos, sin } = Math
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const groups = (k) => landingCells.flatMap((c, i) => (k === c.type ? [i] : []))
const ps = groups('PS058'),
  dn = groups('DNp47'),
  exc = groups('IN12A001'),
  inh = groups('IN12B018')
const largest = (r, list) => list.reduce((x, j) => max(x, r[j]), 0)
const run = (label, near, cut) => {
  const cfg = diskLab({ rv: 20 })
  const b = diskLab({ rv: 40, az: 0, el: 0, light: d.level }).disks[0]
  b.x -= b.v
  if (!near) b.stop = b.x + b.v * 0.9
  cfg.disks.push(b)
  const w = new CandidateRoom(cfg),
    a = w.flies[0],
    f = a.brain.wings,
    l = a.brain.legs,
    q = a.thirstCandidate.wingPower.descent,
    c = a.thirstCandidate.lplc4
  const prefix = sha(),
    motion = sha(),
    rates = sha(),
    motor = sha()
  const data = {
    near,
    label,
    cut,
    disk: b,
    triggerMS: 900,
    events: 0,
    maxError: 0,
    everAirborne: false,
    footMS: 0,
    pre: 0,
    peak: {},
    trace: [],
  }
  for (let j = 0; j < 200; j++) {
    if (j === 90) Object.assign(w.cut, cut)
    const x = a.x,
      y = a.y,
      theta = a.yaw,
      seen = c.spikes.total.reduce((x, y) => x + y)
    w.step()
    const t1 = [-Infinity, -Infinity]
    for (const r of a.optics.camera.rig.pads)
      if (r.leg < 2) {
        const t = (r.center.x - x) * cos(theta) + (r.center.y - y) * sin(theta)
        t1[r.leg] = max(t1[r.leg], t)
      }
    const spikes = c.spikes.total.reduce((x, y) => x + y) - seen
    const sample = {
      ms: w.ms,
      reach: (t1[0] + t1[1]) / 2,
      extension: (l.extension[0] + l.extension[1]) / 2,
      t1L: t1[0],
      t1R: t1[1],
      z: a.z,
      stroke: a.body.stroke,
      foot: a.mech.foot,
      spikes,
      LPLC4: max(...c.rate),
      PS058: largest(q.rate, ps),
      DNp47: largest(q.rate, dn),
      original: max(...f.land),
      exc: largest(q.rate, exc),
      inh: largest(q.rate, inh),
      cascade: max(...q.intermediate),
    }
    const row = Object.values(sample)
    data.columns ??= Object.keys(sample)
    assert.ok(row.every(Number.isFinite))
    data.maxError = max(data.maxError, w.maxError)
    if (j < 90) {
      if (j >= 70) data.pre += sample.reach / 20
      prefix.update(JSON.stringify([x, y, theta, ...row, ...l.mn, ...q.rate, ...c.rate]))
      continue
    }
    for (const [k, v] of Object.entries(sample)) data.peak[k] = max(data.peak[k] ?? -Infinity, v)
    if (j % 5 === 0 || spikes) data.trace.push(row)
    data.events += spikes
    if (a.thorax.air.total > 0) data.everAirborne = true
    if (a.mech.foot > 0) data.footMS += 10
    rates.update(JSON.stringify([...q.rate, ...f.land]))
    motor.update(Buffer.from(l.mn.buffer, l.mn.byteOffset, l.mn.byteLength))
    motion.update(JSON.stringify([a.x, a.y, a.z, a.yaw, ...t1, ...l.extension]))
  }
  data.excursion = data.peak.reach - data.pre
  data.prefix = prefix.digest('hex')
  data.cells = rates.digest('hex')
  data.motor = motor.digest('hex')
  data.motion = motion.digest('hex')
  return data
}
const A = d.arms
for (const [name, cut] of Object.entries({
  intact: {},
  noEye: { LPLC4: true },
  noBridge: { noPS058Output: true },
  noCore: { noEnsembleCore: true },
  noExtra: { noEnsembleAxons: true },
  noExc: { IN12A001: true },
  noInh: { IN12B018: true },
  replay: {},
})) {
  const r = (A[name] = {})
  for (const near of [false, true]) {
    const k = near ? 'near' : 'far'
    r[k] = run(name, near, cut)
    console.log(name, k, r[k].prefix.slice(0, 9), r[k].events, r[k].excursion.toPrecision(6))
    save()
    global.gc?.()
  }
  const delta = r.near.excursion - r.far.excursion
  d.effects[name] = {
    delta,
    loss: d.effects.intact ? d.effects.intact.delta - delta : 0,
    motor: r.near.motor !== r.far.motor,
    extension: r.near.peak.extension - r.far.peak.extension,
  }
}
const all = Object.values(A).flatMap((r) => [r.near, r.far])
d.checks = {
  clean: clean() && git('rev-parse', 'HEAD') === d.gitHead,
  sameHistory: all.every((r) => r.prefix === A.intact.far.prefix),
  conserved: all.every((r) => r.maxError < 1e-5),
  sensory: A.noEye.near.events === 0 && A.noEye.far.events === 0,
  interrupted: A.noBridge.near.peak.cascade === 0,
  replay: ['near', 'far'].every((k) =>
    ['cells', 'motor', 'motion'].every((j) => A.intact[k][j] === A.replay[k][j]),
  ),
}
d.outcome = {
  additionalEvents: A.intact.near.events > A.intact.far.events,
  extended: d.effects.intact.delta > 0,
  extraAxons: d.effects.noExtra.loss > 0,
  contact: A.intact.near.footMS > 0 && A.intact.near.everAirborne,
}
d.integrity = Object.values(d.checks).every(Boolean)
d.allPassed = d.integrity && Object.values(d.outcome).every(Boolean)
d.complete = true
save()
console.log(d.checks, d.outcome)
if (!d.allPassed) process.exitCode = 1
