// A stimulus rig for the *same* hearing and BANC step used in the room.
// All pulse definitions live here. The live neural code receives samples.
import { ReproductiveCircuit } from '../reproduction/oviposition.mjs'
import { bindHearing } from '../thirst_circuit/hearing.mjs'
import ears from '../thirst_circuit/auditory.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const out = process.argv.indexOf('--out')
assert.ok(out >= 2)
const target = process.argv[out + 1]
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'reproduction', 'unified'),
  scope:
    'VPO input convergence under passive playback. Time in milliseconds. 800 ms pre, 1000 ms playback, 600 ms post. Pulse waveform truncated at 12 ms. Sex peptide is an imposed endocrine variable for the mated control. Does not measure successful mating.',
  anatomy: {
    receptors: ears.groups['JO-A'].length + ears.groups['JO-B'].length,
    central: ears.groups.relay.length,
    partners: ears.groups.parallel.length,
  },
  fields: 'ms rms joA joB early parallel pc1 pc2l vpoEN vpoDN reject aperture extrusion membraneL membraneR',
  arms: {},
  complete: false,
}
function save() {
  writeFileSync(target + '.new', JSON.stringify(report, null, 2) + '\n')
  renameSync(target + '.new', target)
}
const digest = () => createHash('sha256')
function play({ hz = 232, ipi = 35, peak = 1, rms = null, sp = 0, cut = {}, legacy = false }) {
  const b = new ReproductiveCircuit()
  const s = {
    sound: 0,
    pressure: 0,
    alarm: 0,
    compliance: 0,
    siteSugar: 0,
    hunger: 0.3,
    uterinePressure: 0,
    terminalTouch: 0,
  }
  const fly = { brain: { banc: b }, stimulus: s, thirstCandidate: {} }
  bindHearing(fly)
  const x = fly.thirstCandidate.hearing
  const sub = s.acoustic.length / 10
  const samples = Float64Array.from({ length: 1000 * sub }, (_, i) => {
    const t = ipi === 0 ? i / sub : (i % (ipi * sub)) / sub
    return ipi !== 0 && t >= 12 ? 0 : Math.sin((2 * Math.PI * t * hz) / 1000)
  })
  const power = Math.sqrt(mean(samples.map((v) => v * v)))
  const scale = rms === null ? peak : rms / power
  for (let j = 0; j < samples.length; j++) samples[j] *= scale
  const records = []
  const neural = digest(),
    valve = digest(),
    upstream = digest(),
    antenna = digest(),
    pC1Only = digest()
  let firstOpen = null
  for (let i = 0; i < 240; i++) {
    const t = i * 10 - 800
    const segment = s.acoustic.fill(0)
    if (t >= 0 && t < 1000) segment.set(samples.subarray(t * sub, (t + 10) * sub))
    // Legacy scalar bypass test. Neither hunger nor the old audio mean
    // is a replacement for displacement of the antenna.
    if (legacy) {
      s.sound = 1
      s.hunger = 1
      s.pressure = 0.83
    }
    b.step(s, { sp, load: 0 }, cut, 0.01)
    const row = [
      (i + 1) * 10,
      x.power,
      ...x.activity,
      mean(x.rate.relay),
      mean(x.rate.parallel),
      mean(b.pC1),
      mean(b.pC2l),
      mean(b.vpoEN),
      mean(b.vpo),
      mean(b.reject),
      b.aperture,
      b.extrusion,
      ...x.voltage.vpo,
    ]
    assert.ok(row.every(Number.isFinite))
    if (b.aperture > 0.46) firstOpen ??= row[0]
    records.push(row)
    upstream.update(JSON.stringify([x.activity, b.pC1]))
    antenna.update(JSON.stringify([x.activity, x.rate['JO-A'], x.rate['JO-B']]))
    pC1Only.update(JSON.stringify(b.pC1))
    neural.update(JSON.stringify([b.pC2l, b.vpoEN, b.vpo, b.reject]))
    valve.update(JSON.stringify([b.aperture, b.extrusion]))
  }
  const avg = (key, start, end) => mean(records.slice(start, end).map((v) => v[key]))
  const observation = (k) => ({
    quiet: avg(k, 60, 80),
    early: avg(k, 80, 100),
    mean: avg(k, 100, 180),
    late: avg(k, 220, 240),
    peak: Math.max(...records.slice(80, 180).map((v) => v[k])),
  })
  return {
    hz,
    ipi,
    peak: scale,
    rms: scale * power,
    cut,
    sp,
    legacy,
    firstOpen,
    joA: observation(2),
    joB: observation(3),
    early: observation(4),
    pc1: observation(6),
    pC2: observation(7),
    vpoEN: observation(8),
    vpo: observation(9),
    rejection: observation(10),
    aperture: observation(11),
    upstream: upstream.digest('hex'),
    antenna: antenna.digest('hex'),
    pC1Only: pC1Only.digest('hex'),
    neural: neural.digest('hex'),
    body: valve.digest('hex'),
    samples: records
      .filter((r, i) => i % 10 === 9 || (i >= 76 && i < 90))
      .map((row) => row.map((x) => +x.toFixed(7))),
  }
}
const trials = {
  virgin: {},
  silent: { peak: 0 },
  mated: { sp: 1 },
  noEar: { cut: { hearing: true } },
  noJOids: { cut: { bancIds: [...ears.groups['JO-A'], ...ears.groups['JO-B']] } },
  noP1: { cut: { pC1: true } },
  noP1Ids: { cut: { bancIds: ears.groups.pC1 } },
  noReturn: { cut: { noAuditoryReturns: true } },
  noPcReturn: { cut: { noPcReturn: true } },
  noDnReturn: { cut: { noDnReturn: true } },
  noReturnNoRelay: { cut: { noAuditoryReturns: true, auditoryRelay:true } },
  noReturnNoVpo: { cut: { noAuditoryReturns: true, vpoEN:true } },
  noVpoToP1: { cut: { 'vpo>pC1': true } },
  noP2ToP1: { cut: { 'pC2l>pC1': true } },
  noVpoEN: { cut: { vpoEN: true } },
  noVpoIds: { cut: { bancIds: ears.groups.vpoEN } },
  noP2: { cut: { pC2: true } },
  noVpoDN: { cut: { vpoDN: true } },
  noRelay: { cut: { auditoryRelay: true } },
  noParallel: { cut: { auditoryParallel: true } },
  noSAG: { cut: { SAG: true } },
  noAdaptation: { cut: { joStatic: true } },
  scramble: { legacy: true },
  restore: {},
  countModel: { cut: { soundLinear: true } },
  inhibition: { cut: { soundStrongInhibition: true } },
  nt: { cut: { soundPredicted: true } },
  // Equal RMS and equal peak comparisons are independently classified.
  rapid: { ipi: 15 },
  slow: { ipi: 100 },
  sine: { hz: 146, ipi: 0, peak: 0.5 },
  matched: { rms: 0.35 },
  matchedFast: { ipi: 15, rms: 0.35 },
  matchedSlow: { ipi: 100, rms: 0.35 },
  matchedSine: { hz: 146, ipi: 0, rms: 0.35 },
}
for (const [k, v] of Object.entries(trials)) {
  const r = (report.arms[k] = play(v))
  console.log(
    k,
    r.vpoEN.mean.toFixed(5),
    r.vpo.mean.toFixed(5),
    r.aperture.quiet.toFixed(5),
    r.aperture.peak.toFixed(5),
    r.firstOpen,
  )
  save()
  globalThis.gc?.()
}
const m = report.arms,
  ref = m.virgin
report.checks = {
  quiet: m.silent.firstOpen === null && m.silent.aperture.peak === 0,
  onlyWaveform: m.scramble.body === ref.body && m.scramble.neural === ref.neural,
  currentReachedTerminal: ref.vpo.mean > m.silent.vpo.mean && ref.aperture.peak > m.silent.aperture.peak,
  ears: m.noEar.aperture.peak === 0 && m.noEar.body === m.noJOids.body && m.noEar.neural === m.noJOids.neural,
  projection:
    m.noVpoEN.aperture.peak === 0 && m.noVpoIds.body === m.noVpoEN.body && m.noVpoEN.neural === m.noVpoIds.neural,
  terminal: m.noVpoDN.aperture.peak === 0,
  // Preserve the prior joint antenna + pC1 test, including a mismatch
  // if pC1 is now also a target of the newly measured feedback.
  antennaIntact: [m.noRelay,m.noVpoEN,m.noReturn,m.noP1,m.noVpoDN].every(a=>a.antenna===ref.antenna),
  categoryAndID: m.noP1.pC1Only===m.noP1Ids.pC1Only && m.noP1.neural===m.noP1Ids.neural && m.noP1.body===m.noP1Ids.body,
  withoutReturns: m.noReturnNoRelay.upstream===m.noReturn.upstream && m.noReturnNoVpo.upstream===m.noReturn.upstream,
  upstreamIntact: m.noRelay.upstream === ref.upstream && m.noVpoEN.upstream === ref.upstream,
  sensitivityToStatus:
    m.mated.aperture.mean < ref.aperture.mean &&
    m.noP1.aperture.mean < ref.aperture.mean &&
    m.noSAG.aperture.mean < ref.aperture.mean,
  reconnect: ref.body === m.restore.body && ref.neural === m.restore.neural,
}
report.phenotype = {
  matchedPreference:
    m.matched.vpo.mean > Math.max(m.matchedFast.vpo.mean, m.matchedSlow.vpo.mean, m.matchedSine.vpo.mean),
  pulsePreference: ref.vpo.mean > Math.max(m.rapid.vpo.mean, m.slow.vpo.mean, m.sine.vpo.mean),
  opening: ref.firstOpen !== null && ref.firstOpen > 800 && m.mated.firstOpen === null,
}
report.complete = true
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
save()
if (!report.allPassed) process.exitCode = 1
