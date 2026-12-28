// Verify propagation and ordering on an actual pair, with a receiver-only
// lesion. No sound, hormones, touch or motion are supplied by this test.
import '../unified/native_node.mjs'
import { setup } from '../unified/scenes.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { mean } from '../motor/connect.mjs'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const arg = (k, def) => (args.includes(k) ? args[args.indexOf(k) + 1] : def)
const target = arg('--out')
const ticks = Number(arg('--ticks', '240'))
assert.ok(target && Number.isInteger(ticks) && ticks > 0)
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'unified', 'reproduction', 'audit'),
  scene: 'orchard',
  ticks,
  scope:
    'Unfertilized founder pair. At every step reproduce the acoustic field from the previous physical wing output and locations. No synthesized playback stimulus.',
  columns:
    'ms distance songRMS priorAir currentRMS joA joB relay vpoEN pc2 pc1 vpoDN reject aperture clasp gap aSP22_Hz curl wingL wingR',
  arms: {},
  complete: false,
}
function save() {
  writeFileSync(target + '.partial', JSON.stringify(report, null, 2) + '\n')
  renameSync(target + '.partial', target)
}
const sumsq = (v) => Math.sqrt(mean(v.map((z) => z * z)))
const hash = () => createHash('sha256')
function run(key, cut) {
  const cfg = setup(report.scene)
  const w = new CandidateRoom(cfg, { cut }),
    f = w.flies.find((a) => a.sex === 'F'),
    m = w.flies.find((a) => a.sex === 'M')
  const brain = f.brain.banc,
    ear = f.thirstCandidate.hearing,
    source = m.thirstCandidate.source
  const seal = w.links[0].seal
  const physical = hash(),
    received = hash(),
    neural = hash(),
    body = hash()
  const response = {
    cut,
    initialStored: f.reproductive.tract.stored,
    initialReceived: f.reproductive.tract.spermReceived,
    peak: {},
    first: {},
    records: [],
    maxAbsError: 0,
    maxRmsError: 0,
    coincident: 0,
    firstAtSourceMS: null,
    firstReturnedToSourceScaleMS: null,
    maxDelayedRmsError: 0,
    locked: 0,
    received: 0,
    steps: 0,
  }
  assert.equal(response.initialStored, 0)
  assert.equal(response.initialReceived, 0)
  const names = report.columns.split(' ')
  for (let j = 0; j < ticks; j++) {
    const d = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
    const priorSong = m.muscle.song ?? 0
    const expected = source.wave.map((z) => z * Math.exp(-d / 7))
    const prior = sumsq(expected)
    w.step()
    const acoustic = f.stimulus.acoustic
    // The emitter is normalized RMS. The ear receives mm/s at a
    // distance. Undo the common physical conversion before comparing
    // crossings. The pointwise signed waveform check remains independent.
    const atSource = sumsq(acoustic) / (10 * Math.exp(-d / 7))
    response.maxDelayedRmsError = Math.max(response.maxDelayedRmsError, Math.abs(atSource - priorSong))
    if (m.muscle.song > 1e-6) response.firstAtSourceMS ??= w.ms
    if (atSource > 1e-6) response.firstReturnedToSourceScaleMS ??= w.ms
    const err = Math.max(...expected.map((v, i) => Math.abs(v - acoustic[i])))
    response.maxAbsError = Math.max(response.maxAbsError, err)
    response.maxRmsError = Math.max(response.maxRmsError, Math.abs(sumsq(source.wave) - 10 * m.muscle.song))
    const row = [
      w.ms,
      d,
      m.muscle.song,
      prior,
      ear.power,
      ...ear.activity,
      mean(ear.rate.relay),
      mean(brain.vpoEN),
      mean(brain.pC2l),
      mean(brain.pC1),
      mean(brain.vpo),
      mean(brain.reject),
      f.reproductive.valve.open,
      seal.clasp,
      seal.separation,
      mean(m.reproductive.engagement.terminal.firing),
      m.reproductive.engagement.curl,
      m.reproductive.song.left,
      m.reproductive.song.right,
    ]
    assert.equal(ear.steps, w.ms)
    assert.ok(m.alive && f.alive && row.length === names.length && row.every(Number.isFinite))
    for (let k = 1; k < names.length; k++) {
      const name = names[k]
      response.peak[name] = Math.max(response.peak[name] ?? 0, row[k])
      if (row[k] > 1e-6) response.first[name] ??= w.ms
    }
    if (f.reproductive.valve.open > 0.46 && seal.clasp > 0.56) response.coincident++
    if (seal.engaged) response.locked++
    physical.update(JSON.stringify(Array.from(source.wave)))
    received.update(JSON.stringify(Array.from(acoustic)))
    neural.update(JSON.stringify([brain.vpoEN, brain.pC2l, brain.vpo, brain.reject]))
    body.update(
      JSON.stringify([
        f.x,
        f.y,
        f.z,
        f.yaw,
        f.reproductive.valve.open,
        f.reproductive.valve.extension,
        seal.clasp,
        seal.separation,
        seal.engaged,
      ]),
    )
    if (j < 70 || j % 10 === 9) response.records.push(row.map((x) => +x.toFixed(8)))
  }
  response.received = f.reproductive.tract.spermReceived
  response.steps = ear.steps
  response.hashes = [physical, received, neural, body].map((h) => h.digest('hex'))
  console.log(
    key,
    response.peak.songRMS,
    response.peak.joA,
    response.peak.aperture,
    response.peak.clasp,
    response.locked,
    response.maxAbsError,
    response.maxRmsError,
  )
  return response
}
for (const [k, cut] of Object.entries({ intact: {}, receptorsOff: { joA: true, joB: true }, restore: {} })) {
  report.arms[k] = run(k, cut)
  save()
  globalThis.gc?.()
}
const { intact: A, receptorsOff: B, restore: C } = report.arms
report.checks = {
  transmission: Object.values(report.arms).every((r) => r.maxAbsError < 1e-10 && r.maxRmsError < 1e-10),
  emission: Object.values(report.arms).every(
    (r) =>
      r.peak.songRMS > 0 &&
      r.peak.currentRMS > 0 &&
      r.maxDelayedRmsError < 1e-10 &&
      r.firstAtSourceMS !== null &&
      r.firstReturnedToSourceScaleMS === r.firstAtSourceMS + 10,
  ),
  receptorDependency: A.peak.joA > 0 && A.peak.joB > 0 && B.peak.joA === 0 && B.peak.joB === 0,
  neuralDependency: A.hashes[2] !== B.hashes[2],
  physicalDependency: A.hashes[3] !== B.hashes[3],
  restore: A.hashes.every((h, j) => h === C.hashes[j]),
}
report.differentUnitsCrossing = A.first.currentRMS > A.first.songRMS
report.phenotype = {
  jointOpening: A.coincident > 0,
  engagement: A.locked > 0,
  transfer: A.received > 0,
}
report.complete = true
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
save()
if (!report.allPassed) process.exitCode = 1
