// Free body. Two objects on pre-set tracks; never re-aim at a moving fly.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [repo, out, mode = 'fields'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { diskLab } = await load('radial/disk')
const { landingCells: units } = await load('thirst_circuit/landing_ensemble')
const { types, leg } = await load('motor/connect')
const hash = () => createHash('sha256')
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  mode,
  scope:
    'Same dark disk at 45 degrees above the horizon to initiate flight. Initial position of a second disk sets its own approach near one second. No visibility or heading is imposed. T1 reach comes from the live tarsal geometry, not a label. Shared court cells have a one-sample delay. The late window 900..2000 ms and the first 900 ms are disjoint.',
  complete: false,
  arms: {},
}
assert.ok(!d.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max, min, abs, hypot, cos, sin } = Math
const sum = (x) => x.reduce((a, b) => a + b, 0)
const groups = Object.fromEntries(
  [...new Set(units.map((u) => u.type))].map((k) => [k, units.flatMap((c, j) => (c.type === k ? [j] : []))]),
)
const t1 = (name) => types.legMN.flatMap((v, j) => (leg.legMN[j] < 2 && v === name ? [j] : []))
const ext = t1('Ti extensor MN'),
  flx = t1('Ti flexor MN')
function run(label, az = 0, el = 0, still = false, cut = {}, light = 0, sex = 'M', rv = 40) {
  const cfg = diskLab({ rv: 20 })
  cfg.flies[0].sex = sex
  const disk = diskLab({ rv, az, el, light }).disks[0]
  const ratio = 1 - disk.v / hypot(disk.x, disk.y, disk.z)
  for (const k of ['x', 'y', 'z']) disk[k] *= ratio
  if (still) disk.v = 0
  cfg.disks.push(disk)
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    f = a.brain.wings,
    l = a.brain.legs,
    s = a.thirstCandidate,
    q = s.wingPower.descent,
    z = a.reproductive.engagement?.terminal,
    n = s.lplc4
  const d = {
    label,
    az,
    el,
    cut,
    sex,
    disk,
    early: {},
    late: {},
    events: [0, 0],
    first: {},
    delta: [0, 0],
    messages: [],
    errors: {},
    frames: [],
    rateMax: new Array(units.length).fill(0),
  }
  const eq = (name, v) => (d.errors[name] = max(abs(v), d.errors[name] ?? 0))
  const ant = hash(),
    bio = hash(),
    muscle = hash(),
    body = hash(),
    legs = hash()
  let baseline = 0
  for (let i = 0; i < 200; i++) {
    const yaw = a.yaw,
      px = a.x,
      py = a.y,
      pz = a.z
    const arm = z ? z.arm.slice() : null,
      trace = z ? z.trace.arm.slice() : null
    const old = sum(n.spikes.total)
    w.step()
    const t = w.ms < 900 ? 0 : 1
    const spikes = sum(n.spikes.total) - old
    const reached = [-Infinity, -Infinity]
    for (const pad of a.optics.camera.rig.pads)
      if (pad.leg === 0 || pad.leg === 1) {
        const reach = (pad.center.x - px) * cos(yaw) + (pad.center.y - py) * sin(yaw)
        reached[pad.leg] = max(reached[pad.leg], reach)
      }
    const reach = sum(reached) * 0.5
    if (i >= 69 && i < 89) baseline += reach / 20
    const v = {
      ms: w.ms,
      z: a.z,
      stroke: a.body.stroke,
      land: sum(f.land) * 0.25,
      relativeYaw: yaw,
      voltage: max(...n.current),
      lplc: max(...n.rate),
      spikes,
      eye: max(...q.eye),
      cascade: max(...q.intermediate),
      dn: max(...q.descending),
      T1ext: sum(ext.map((j) => l.mn[j])) / ext.length,
      T1flex: sum(flx.map((j) => l.mn[j])) / flx.length,
      T1reach: reach,
      T1extension: (l.extension[0] + l.extension[1]) / 2,
      flights: a.thorax.air.total,
      foot: a.mech.foot,
    }
    for (const [name, j] of Object.entries(groups)) v[name] = max(...j.map((k) => q.rate[k]))
    for (const [j, unit] of units.entries()) {
      const [name, k] = unit.owner
      if (q.bypass) continue
      if (name === 'land') eq('landing', f.land[k] - q.rate[j])
      if (name === 'relay') eq('wing', s.wingPower.relay[k] - q.rate[j])
      if (name === 'arm' && z) eq('arm', arm[k] - q.rate[j])
      if (name === 'asp') eq('asp', q.rate[j] - (trace?.[k] || 0))
      d.rateMax[j] = max(d.rateMax[j], q.rate[j])
    }
    eq('clock', q.bypass ? q.steps : q.steps - i - 1)
    eq('cycles', q.bypass ? q.cycles : q.cycles - i - 1)
    eq('balance', w.maxError)
    d.events[t] += spikes
    const which = t ? d.late : d.early
    for (const [k, x] of Object.entries(v)) {
      assert.ok(Number.isFinite(x), k)
      which[k] = max(which[k] ?? -Infinity, x)
      if (x > 0) d.first[k] ??= w.ms
    }
    d.columns ??= Object.keys(v)
    if (i % 5 === 0 || spikes || i === 199) d.frames.push(Object.values(v).map((x) => +x.toPrecision(7)))
    ant.update(JSON.stringify([w.ms, ...n.rate]))
    bio.update(JSON.stringify([w.ms, ...q.rate, ...q.input]))
    muscle.update(Buffer.from(l.mn.buffer, l.mn.byteOffset, l.mn.byteLength))
    body.update(JSON.stringify([w.ms, a.z, a.x, a.y, a.yaw, ...l.extension, ...reached]))
    legs.update(JSON.stringify([w.ms, ...reached]))
  }
  d.baseline = baseline
  d.excursion = d.late.T1reach - baseline
  d.optic = ant.digest('hex')
  d.central = bio.digest('hex')
  d.motor = muscle.digest('hex')
  d.body = body.digest('hex')
  d.legs = legs.digest('hex')
  d.integrity = Object.entries(d.errors).every(([k, v]) => v < (k === 'balance' ? 1e-5 : 1e-12))
  return d
}
const original =
  mode === 'fields'
    ? [
        ['fixed', 0, 0, true],
        ['front'],
        ['below', 0, -25],
        ['lateral', 90],
        ['bright', 0, 0, false, {}, 2],
        ['reverseAz', -90],
        ['female', 0, 0, false, {}, 0, 'F'],
        ['restore'],
      ]
    : [
        ['front'],
        ['noPS', 0, 0, false, { PS058: true }],
        ['noVisualRelay', 0, 0, false, { noPS058Output: true }],
        ['noLPLC4', 0, 0, false, { LPLC4: true }],
        ['noCore', 0, 0, false, { noEnsembleCore: true }],
        ['noExtra', 0, 0, false, { noEnsembleAxons: true }],
        ['noInhibitory', 0, 0, false, { IN12B018: true }],
        ['noExcitatory', 0, 0, false, { IN12A001: true }],
        ['restore'],
      ]
// Retain both polarities. Changes in terminal pulses, motor output
// and contact are tested independently of flight detection.
const trial =
  mode === 'brightCuts' || mode === 'darkCuts'
    ? [['fixed', 0, 0, true], ...original, ['noAdded', 0, 0, false, { noLandingEnsemble: true }]].map(
        ([name, az = 0, el = 0, still = false, cut = {}]) => [
          name,
          az,
          el,
          still,
          cut,
          mode === 'brightCuts' ? 2 : 0,
        ],
      )
    : mode === 'pairedSpeeds'
      ? [
          ['fixed', 0, 0, true],
          ['front'],
          ...[20, 40, 80].flatMap((rv) =>
            [0, 2].flatMap((light) =>
              [false, true].map((still) => [
                'rv' + rv + 'L' + light + (still ? 'fixed' : 'moving'),
                0,
                0,
                still,
                {},
                light,
                'M',
                rv,
              ]),
            ),
          ),
          ['restore'],
        ]
      : original
const A = d.arms
for (const row of trial) {
  const v = (A[row[0]] = run(...row))
  console.log(
    v.label,
    v.integrity,
    v.events,
    v.late.PS058.toPrecision(3),
    v.late.DNp47.toPrecision(3),
    v.excursion.toFixed(4),
    v.late.z.toFixed(4),
  )
  if (!v.integrity) console.log(v.errors)
  save()
  global.gc?.()
}
d.checks = {
  version: clean() && git('rev-parse', 'HEAD') === d.gitHead,
  readout: Object.values(A).every((a) => a.integrity),
  replay: ['optic', 'central', 'motor', 'body'].every((k) => A.front[k] === A.restore[k]),
}
if (A.noPS)
  Object.assign(d.checks, {
    ps: A.noPS.late.PS058 === 0,
    relay: A.noVisualRelay.late.cascade === 0,
    noLPLC4: A.noLPLC4.events.every((n) => !n) && A.noLPLC4.late.eye === 0,
    core: A.noCore.late.dn === 0,
  })
d.functional = {
  visualEvents: A.front.events[1] > 0,
  visualRelay: A.front.events[1] > 0 && A.front.late.PS058 > 0,
  distal: A.front.events[1] > 0 && A.front.late.DNp47 > 0,
}
if (A.fixed)
  Object.assign(d.functional, {
    enhanced: A.front.events[1] > A.fixed.events[1],
    reach: A.front.excursion > A.fixed.excursion,
  })
if (A.noPS)
  Object.assign(d.functional, {
    mediated: A.front.events[1] > 0 && A.front.late.DNp47 > A.noVisualRelay.late.DNp47,
    body: A.noCore.body !== A.front.body,
  })
if (A.noAdded) {
  d.interventions = Object.fromEntries(
    ['noCore', 'noExtra', 'noInhibitory', 'noExcitatory', 'noAdded', 'noLPLC4', 'noVisualRelay'].map((k) => [
      k,
      {
        deltaReach: A.front.excursion - A[k].excursion,
        deltaT1: A.front.late.T1extension - A[k].late.T1extension,
        deltaDNp47: A.front.late.DNp47 - A[k].late.DNp47,
        bodyChanged: A.front.body !== A[k].body,
        legsChanged: A.front.legs !== A[k].legs,
      },
    ]),
  )
  d.functional.relayReach = A.front.excursion > A.noVisualRelay.excursion
  d.functional.addedReach = A.front.excursion > A.noAdded.excursion
}
d.complete = true
d.integrity = Object.values(d.checks).every(Boolean)
d.allPassed = d.integrity && Object.values(d.functional).every(Boolean)
save()
console.log(d.checks, d.functional)
if (!d.allPassed) process.exitCode = 1
