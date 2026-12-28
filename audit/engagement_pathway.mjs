// Component assay only. A test pulse train enters the two aSP22 terminals.
// No courtship action, leg or mouth position is injected. Motor thresholds
// from the reference paper are never used to initiate a movement.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { setup } from '../unified/scenes.mjs'
import { terminalStep, transmit, sumOral } from '../thirst_circuit/engagement.mjs'
import atlas from '../thirst_circuit/engagement.json' with { type: 'json' }
import male from '../reproduction/male.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const idsOf = (type) =>
  Object.values(atlas.cells)
    .filter((c) => c[1] === type)
    .map((c) => c[0])
const times = { jaw: Math.exp(-1.5), arm: Math.exp(-0.8), abd: Math.exp(-0.7) }
const trial = (hz, cut = {}) => {
  const cfg = setup('orchard')
  cfg.flies.length = 1
  cfg.food = []
  cfg.boxes = []
  const w = new CandidateRoom(cfg, { cut: { ...cut, flight: true, walk: true } })
  const a = w.flies[0],
    b = a.brain,
    c = a.thirstCandidate.circuit,
    e = a.reproductive.engagement,
    z = e.terminal
  const bodyIds = new Set(cut.bodyIds ?? [])
  const v = new Float64Array(2)
  const peak = {},
    before = {},
    tHalf = {},
    rec = []
  const baseline = e.update
  e.update = (_b, _w, s, _cut, dt) => {
    for (let i = 0; i < v.length; i++)
      v[i] = cut.aSP22 || bodyIds.has(male.cells[male.groups.engage[i]][0]) ? 0 : w.ms <= 2000 ? hz / 160 : 0
    terminalStep(z, v, dt)
    transmit(e, z, cut, bodyIds, dt)
    sumOral(c, z)
    return e.curl
  }
  const hash = createHash('sha256')
  let upperError = 0,
    fallError = 0
  const commanded = []
  for (let step = 0; step < 350; step++) {
    const previous = Object.fromEntries(Object.keys(times).map((k) => [k, z.weighted[k][0]]))
    w.step()
    const row = {
      ms: w.ms,
      spikes: z.total[0],
      weightedJaw: mean(z.weighted.jaw),
      weightedAbd: mean(z.weighted.abd),
      weightedArm: mean(z.weighted.arm),
      mn9: b.mn,
      mn4: c.mn4,
      mn7: Math.max(c.labL, c.labR),
      hinge: b.mouth.hinge,
      fore: mean(z.foreForce),
      curl: e.curl,
      lipContact: mean(z.lipHits),
    }
    for (const k of Object.keys(times)) {
      upperError = Math.max(upperError, z.weighted[k][0] - z.total[0])
      if (w.ms > 2000)
        fallError = Math.max(fallError, Math.abs(z.weighted[k][0] - previous[k] * Math.exp(-0.01 / times[k])))
    }
    if (w.ms <= 2000)
      for (const [k, n] of Object.entries(row)) {
        assert.ok(Number.isFinite(n))
        peak[k] = Math.max(peak[k] ?? 0, n)
      }
    if (!(step % 5)) rec.push(row)
    hash.update(JSON.stringify(row))
    commanded.push(row)
  }
  for (const k of ['hinge', 'fore', 'curl']) {
    tHalf[k] = peak[k] > 0 ? (commanded.find((row) => row[k] >= 0.5 * peak[k])?.ms ?? null) : null
  }
  e.update = baseline
  console.log(
    '[aSP22]',
    hz,
    JSON.stringify(cut).slice(0, 36),
    peak.spikes,
    [peak.hinge, peak.mn9, peak.curl, peak.fore].map((v) => +v.toFixed(4)),
    tHalf,
  )
  return {
    hz,
    cut,
    peak,
    tHalf,
    trace: hash.digest('hex'),
    rec,
    upperError,
    fallError,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
  }
}
const arms = {}
for (const [key, hz, cut] of [
  ['silent', 0],
  ['tonic', 5],
  ['weak', 40],
  ['medium', 80],
  ['high', 120],
  ['off', 120, { aSP22: true }],
  ['noMouthIN', 120, { GNG120: true }],
  ['noMouthIDs', 120, { bodyIds: idsOf('GNG120') }],
  ['noLimbIN', 120, { IN12A001: true }],
  ['noLimbIDs', 120, { bodyIds: idsOf('IN12A001') }],
  ['noAbdominal', 120, { abdominalMN: true }],
  ['noLeg', 120, { legMN: true }],
  ['noJaw', 120, { aspOral: true }],
  ['restore', 120],
]) {
  arms[key] = trial(hz, cut)
  globalThis.gc?.()
}
const h = arms.high
const checks = {
  fixedFilters: Object.values(arms).every((r) => r.upperError < 1e-10 && r.fallError < 1e-10),
  silentControl: arms.silent.trace === arms.off.trace && arms.off.peak.fore === 0 && arms.off.peak.curl === 0,
  noFictitiousFluid: Object.values(arms).every(
    (r) => r.foodNL === 0 && r.waterNL === 0 && r.peak.lipContact === 0,
  ),
  legIN: arms.noLimbIN.peak.fore < h.peak.fore && arms.noLimbIN.trace === arms.noLimbIDs.trace,
  oralIN: arms.noMouthIN.peak.mn9 < h.peak.mn9 && arms.noMouthIN.trace === arms.noMouthIDs.trace,
  jawMuscle: arms.noJaw.peak.hinge === 0 && h.peak.hinge > 0,
  abdomen: arms.noAbdominal.peak.curl === 0 && h.peak.curl > 0 && arms.noAbdominal.peak.fore > 0,
  foreLeg: arms.noLeg.peak.fore === 0 && h.peak.fore > 0 && arms.noLeg.peak.curl > 0,
  thresholdOrdering: h.tHalf.hinge !== null && h.tHalf.hinge < h.tHalf.curl && h.tHalf.curl < h.tHalf.fore,
  tonicVsPhasic: arms.tonic.peak.curl < arms.weak.peak.curl && arms.weak.peak.curl < h.peak.curl,
  reconnect: arms.restore.trace === h.trace,
}
console.log('checks', checks)
const out = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'audit', 'reproduction', 'unified'),
  scope:
    'Isolated stimulation in a living single-body model. First half of each response maximum is a descriptive latency, not a measured behaviour probability or a rule for an action.',
  reference: atlas.reference,
  times,
  checks,
  allPassed: Object.values(checks).every(Boolean),
  arms,
}
if (process.argv.includes('--out'))
  writeFileSync(process.argv[process.argv.indexOf('--out') + 1], JSON.stringify(out, null, 2) + '\n')
if (!out.allPassed) process.exitCode = 1
