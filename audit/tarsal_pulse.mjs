// A stimulus-only counterpart to the earlier tether assay. The approach
// is a real moving disk. No launch current or leg/wing trajectory is set.
// Isolated sensory contact is explicitly NOT a mechanical touchdown.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
const [repo, out, mode = 'core', when = '2000', duration = '1000'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out) && +when >= 1000 && +duration > 0)
const git = (...cmd) => execFileSync('git', ['-C', repo, ...cmd], { encoding: 'utf8' }).trim()
const head = git('rev-parse', 'HEAD'),
  clean = () => !git('status', '--porcelain', '--untracked-files=no')
const read = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const { CandidateRoom } = await read('thirst_circuit/candidate')
const { diskLab } = await read('radial/disk')
const { types } = await read('motor/connect')
const { newAxillary, axillary } = await read('thirst_circuit/axillary')
const { max, min, abs } = Math
const sha = () => createHash('sha256')
const avg = (x) => x.reduce((a, b) => a + b, 0) / x.length
const peak = (x) => x.reduce((a, b) => max(a, b), 0)
const dlm = types.ifm.flatMap((t, i) => (t.startsWith('DLMn') ? [i] : []))
const dvm = types.ifm.flatMap((t, i) => (t.startsWith('DVMn') ? [i] : []))
const d = {
  gitHead: head,
  gitDirty: !clean(),
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  scope:
    'Room, disk approach and sensory loop are live. A transient load is applied only at pad sensor inputs after the sampling of the animal. It does not support the mass or set yaw, wing, motor, body, airborne, or flight mode. Exposure after the first two seconds is matched to a sham branch. The 710 ms window is a diagnostic of amplitude only, and does not establish physical folding.',
  startMS: +when,
  pulseMS: +duration,
  mode,
  complete: false,
  arms: {},
}
assert.ok(!d.gitDirty && dlm.length === 10 && dvm.length === 14)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const run = (name, mask, cut = {}) => {
  const w = new CandidateRoom(diskLab({ rv: 20 })),
    a = w.flies[0],
    f = a.brain.wings,
    t = a.thirstCandidate,
    q = t.wingPower,
    g = a.brain.environment.flight,
    h = a.thorax,
    p = a.body
  const sensor = h.feedback
  let event = false,
    applied = 0
  h.feedback = function (fly, s, block) {
    sensor.call(this, fly, s, block)
    if (event) {
      for (let j = 0; j < 6; j++) if (mask & (1 << j)) s.pads[j] = 1
      applied++
    }
  }
  const prefix = sha(),
    neural = sha(),
    motion = sha(),
    post = sha()
  const arr = newAxillary()
  const r = {
    name,
    mask,
    cut,
    averages: {},
    peak: {},
    frames: [],
    touchedAtMS: null,
    physicalTouch: null,
    flightMS: null,
    firstQuietMS: null,
    lastLargeMS: null,
    reactivated: false,
    allQuietBy710: null,
    exposureFrames: 0,
  }
  let last = 0
  const until = +when + max(2000, Number(duration) + 500)
  for (let j = 0; j < until; j += 10) {
    if (j === Number(when)) Object.assign(w.cut, cut)
    event = j >= Number(when) && j < +when + Number(duration) && mask > 0
    w.step()
    // Parallel read-only probe. Its outputs are never copied into muscles.
    axillary(a, arr, w.cut)
    const m = w.ms,
      rel = m - d.startMS
    const sumBy = (ids) => ids.reduce((total, i) => total + f.ifm[i], 0) / ids.length
    const spikeCount = (ids) =>
      f.power.spikes.reduce((v, bits) => v + ids.reduce((k, i) => k + ((bits >>> i) & 1), 0), 0)
    const left = f.power.spikes
    const row = {
      ms: m,
      z: a.z,
      physicalFoot: a.mech.foot,
      realHits: a.mech.hits,
      measured: avg(a.stimulus.pads),
      onset: peak(f.contact.slice(0, 6)),
      sustained: avg(f.contact.slice(6, 12)),
      moon: avg(f.moon),
      peakMoon: peak(f.moon),
      land07: max(f.land[0], f.land[1]),
      land10: max(f.land[2], f.land[3]),
      activate: peak(g.drive),
      wing: peak(f.drive),
      launch: avg(g.drive),
      boost: avg(f.boost),
      excitation: avg(f.ifm),
      DLMinput: sumBy(dlm),
      DVMinput: sumBy(dvm),
      DLM: spikeCount(dlm),
      DVM: spikeCount(dvm),
      twitch: h.pulses,
      calcium: avg(p.calcium),
      iii1: avg(arr.rate.iii1),
      iii3: avg(arr.rate.iii3),
      upper: avg(g.upper),
      inhibit: avg(g.inhibit),
      stroke: p.stroke,
      wingL: p.left,
      wingR: p.right,
      frequency: p.frequency,
      force: h.force,
      weight: a.drive.capacity,
      obstruction: h.obstruction,
      grip: a.mech.foot,
      flights: h.air.total,
    }
    if (mode === 'terminals') {
      const z = q.wingInhibition
      Object.assign(row, {
        interL: z.v[0],
        interR: z.v[1],
        legSyn: avg(z.fromJoints),
        padSyn: avg(z.fromPads),
        wingSyn: avg(z.fromWing),
        afferent: avg(z.incoming),
        release: avg(z.outgoing),
        viaInter: avg(z.viaInter),
        arrivals: avg(z.inhibition),
        depression: avg(z.incoming) - avg(z.outgoing),
      })
    }
    if (m === Number(when)) r.atStart = row
    if (row.flights) r.flightMS ??= m
    if (event) {
      r.touchedAtMS ??= m
      r.exposureFrames++
    }
    if (m > d.startMS && row.physicalFoot > 0) r.physicalTouch ??= m
    if (rel > 0) {
      if (row.stroke < 0.01) r.firstQuietMS ??= rel
      if (row.stroke > 0.2) {
        r.lastLargeMS = rel
        if (r.firstQuietMS !== null) r.reactivated = true
      }
      if (rel >= 710 && rel <= +duration) last = max(last, row.stroke)
      if (rel === 710) r.at710 = row
    }
    r.columns ??= Object.keys(row)
    const values = Object.values(row)
    assert.ok(values.every(Number.isFinite))
    const record = [a.x, a.y, a.z, a.yaw, p.left, p.right, p.stroke, ...a.brain.legs.mn]
    if (rel <= 0) prefix.update(JSON.stringify([record, values, ...f.moon, ...left]))
    else {
      neural.update(JSON.stringify([...f.moon, ...f.ifm, ...g.drive, ...left]))
      motion.update(JSON.stringify(record))
      post.update(JSON.stringify(values))
    }
    const epoch =
      rel <= -500
        ? null
        : rel <= 0
          ? 'before'
          : rel <= 100
            ? 'early'
            : rel <= 710
              ? 'next610'
              : rel <= +duration
                ? 'hold'
                : 'released'
    if (epoch) {
      const pool = (r.averages[epoch] ??= { count: 0 })
      pool.count++
      for (const [k, v] of Object.entries(row)) {
        pool[k] = (pool[k] ?? 0) + v
        r.peak[k] = max(r.peak[k] ?? -Infinity, v)
      }
    }
    if (rel % 50 === 0 || (rel >= 0 && rel < 150) || rel === 710)
      r.frames.push(values.map((x) => Number(x.toPrecision(10))))
  }
  r.applied = applied
  r.allQuietBy710 = +duration >= 710 ? last < 0.01 : null
  for (const bucket of Object.values(r.averages))
    for (const k in bucket) if (k !== 'count') bucket[k] /= bucket.count
  r.balance = w.maxError
  r.prefix = prefix.digest('hex')
  r.neural = neural.digest('hex')
  r.motion = motion.digest('hex')
  r.post = post.digest('hex')
  return r
}
const masks =
  mode === 'terminals'
    ? {
        noGABA: [63, { noWingGABA: true }],
        noGabaSham: [0, { noWingGABA: true }],
        noInter: [63, { IN17B006: true }],
        noInterFromIds: [63, { bodyIds: [800593, 800826] }],
        noInterOut: [63, { noIN17Axon: true }],
        noExisting: [63, { noOtherWingGABA: true }],
        noLegIn: [63, { noLegToIN17: true }],
        noPadIn: [63, { noContactToIN17: true }],
        noWingIn: [63, { noWingToIN17: true }],
        left: [16],
        right: [32],
        fore: [3],
        mid: [12],
        rear: [48],
        noSN: [63, { SNpp30: true }],
        noSNsham: [0, { SNpp30: true }],
      }
    : mode === 'wing'
      ? {
          noWing: [63, { wingCS: true }],
          noWingSham: [0, { wingCS: true }],
          noFeedback: [63, { airFeedback: true }],
          noFeedbackSham: [0, { airFeedback: true }],
          noTdt: [63, { tdtWing: true }],
          noTdtSham: [0, { tdtWing: true }],
          noRaise: [63, { raiseToPower: true }],
          noRaiseSham: [0, { raiseToPower: true }],
          noUpper: [63, { AN19B001: true }],
          noUpperSham: [0, { AN19B001: true }],
          noUpperOther: [63, { AN19B001: true, DNg02: true, DNa08: true, DNp31: true }],
          noUpperTect: [63, { upperToTect: true }],
          noProprio: [63, { wingCS: true, haltere: true, proprioception: true }],
          noWingMoon: [63, { wingCS: true, moon: true }],
          noRelay: [63, { powerRelay: true }],
          noRelaySham: [0, { powerRelay: true }],
          noHinge: [63, { restrict: true, tect: true }],
          noHingeSham: [0, { restrict: true, tect: true }],
        }
      : mode === 'locations'
        ? {
            frontL: [1],
            frontR: [2],
            middleL: [4],
            middleR: [8],
            rearL: [16],
            rearR: [32],
            front: [3],
            middle: [12],
            rear: [48],
          }
        : mode === 'paths'
          ? {
              noMoon: [63, { moon: true }],
              noMoonAxons: [63, { moonAxons: true }],
              noFeedback: [63, { landingConnections: true }],
              noBristle: [63, { bristle: true }],
              noLoad: [63, { legTouch: true }],
              noLeg: [63, { legTouch: true, bristle: true }],
              noAscending: [63, { noAscendingFeedback: true }],
              noPowerFeedback: [63, { postureFeedback: true }],
              noLaunch: [63, { initiation: true }],
              noDrive: [63, { DNg02: true, DNa08: true, DNp31: true }],
            }
          : { front: [3], mid: [12], rear: [48], noMoon: [63, { moon: true }], noPower: [63, { ifm: true }] }
const A = d.arms
for (const [k, items] of Object.entries({ sham: [0], all: [63], ...masks, repeat: [63] })) {
  const r = (A[k] = run(k, ...items))
  console.log(
    k,
    r.flightMS,
    r.atStart.stroke.toFixed(3),
    r.at710.stroke.toFixed(3),
    r.firstQuietMS,
    r.averages.early.moon.toFixed(5),
    r.averages.next610.DLMinput.toFixed(4),
    r.physicalTouch,
  )
  save()
  global.gc?.()
}
d.checks = {
  frozen: clean() && git('rev-parse', 'HEAD') === head,
  initial: Object.values(A).every((r) => r.prefix === A.sham.prefix),
  conservation: Object.values(A).every((r) => r.balance < 1e-5),
  condition:
    A.sham.applied === 0 &&
    Object.values(A).every(
      (r) => r.applied === r.exposureFrames && r.applied === (r.mask ? Number(duration) / 10 : 0),
    ),
  repeat: ['motion', 'neural', 'post'].every((k) => A.all[k] === A.repeat[k]),
}
d.integrity = Object.values(d.checks).every(Boolean)
d.outcome = {
  stimulusFlight: A.all.flightMS !== null && A.all.flightMS <= +when && A.all.atStart.stroke > 0.2,
  contactReachesMoon: A.all.averages.early.moon > A.sham.averages.early.moon,
  contactAttenuation: A.all.at710.stroke < A.sham.at710.stroke,
  amplitudeStopped: A.all.allQuietBy710,
  foldingObserved: null,
}
d.complete = true
save()
console.log(d.checks, d.outcome)
if (!d.integrity) process.exitCode = 1
