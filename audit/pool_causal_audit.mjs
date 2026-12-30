// Same-state branching causal audit on pool at ms=500.
// Tests exact temporal order of GNG252/MN9/hinge retraction, lip break,
// water cessation, and walking onset, comparing free vs tethered and oral cuts.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { prepare } from '../integrated/scenes.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const makeBase = () => ({ w: new CandidateRoom(prepare('pool')) })
const base = makeBase()
for (let k = 0; k < 50; k++) base.w.step() // ms = 500
assert.equal(base.w.ms, 500)
const waterAt500 = base.w.flies[0].stats.waterNL
const snap = saveCandidate(base, 'pool-500ms')
const snapTimes = new Set([500, 580, 600, 630, 750, 1000, 1500, 2000])

const branches = [
  { name: 'free_default', tethered: false, cut: {} },
  { name: 'tethered_default', tethered: true, cut: {} },
  { name: 'free_priorMouthTouch', tethered: false, cut: { priorMouthTouch: true } },
  { name: 'free_noPharynxCollaterals', tethered: false, cut: { noPharynxCollaterals: true } },
  { name: 'free_noLabellarCollaterals', tethered: false, cut: { noLabellarCollaterals: true } },
  { name: 'free_wetReverseKinetics', tethered: false, cut: { wetReverseKinetics: true } },
  { name: 'tethered_wetReverseKinetics', tethered: true, cut: { wetReverseKinetics: true } },
]

const outBranches = []
for (const br of branches) {
  const state = restoreCandidate(snap, makeBase, 'pool-500ms')
  const w = state.w
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const fx = a.x, fy = a.y, fyaw = a.yaw
  Object.assign(w.cut, br.cut)
  const meanOf = (t) => {
    const ids = c.g.byType.get(t)
    assert.ok(ids && ids.length > 0, `missing type ${t}`)
    return ids.reduce((s, i) => s + c.v[i], 0) / ids.length
  }

  let firstBreakLipMs = null, firstRetractHingeMs = null, firstMoveMs = null, lastIntakeMs = null
  const frames = []
  const record = () => {
    const s = a.stimulus, m = a.brain.mouth
    frames.push({
      ms: w.ms,
      speed: r(a.speed, 3),
      waterNL: r(a.stats.waterNL, 3),
      waterLip: r(Math.max(...s.waterLips), 2),
      hinge: r(m.hinge, 3),
      lab: r(0.5 * (m.lab[0] + m.lab[1]), 3),
      pump: r(m.pump, 3),
      LB3a: r(meanOf('LB3a'), 3),
      GNG054: r(meanOf('GNG054'), 3),
      GNG252: r(meanOf('GNG252'), 3),
      GNG458: r(meanOf('GNG458'), 3),
      MN9: r(meanOf('MN9'), 3),
      MN7: r(meanOf('MN7'), 3),
    })
  }
  record() // ms = 500
  for (let k = 0; k < 150; k++) {
    const prevW = a.stats.waterNL
    if (br.tethered) { a.x = fx; a.y = fy; a.yaw = fyaw; a.speed = 0 }
    w.step()
    if (br.tethered) { a.x = fx; a.y = fy; a.yaw = fyaw }
    const waterLip = Math.max(...a.stimulus.waterLips) > 0.05
    if (a.stats.waterNL > prevW + 1e-12) lastIntakeMs = w.ms
    if (firstRetractHingeMs === null && a.brain.mouth.hinge < 0.75) firstRetractHingeMs = w.ms
    if (firstBreakLipMs === null && !waterLip) firstBreakLipMs = w.ms
    if (firstMoveMs === null && a.speed > 0.1) firstMoveMs = w.ms
    if (snapTimes.has(w.ms)) record()
  }

  outBranches.push({
    branch: br.name,
    tethered: br.tethered,
    cut: br.cut,
    totalWaterNL: r(a.stats.waterNL, 3),
    deltaWaterNLFrom500ms: r(a.stats.waterNL - waterAt500, 3),
    firstRetractHingeMs,
    firstBreakLipMs,
    firstMoveMs,
    lastIntakeMs,
    frames,
  })
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  branchPointMs: 500,
  waterAt500NL: r(waterAt500, 3),
  branches: outBranches,
}
const dest = process.argv[2] ?? 'results/audit/phase15cb_pool_causal.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, gitHead: out.gitHead, summary: outBranches.map(b => ({ branch: b.branch, totalWaterNL: b.totalWaterNL, dW500: b.deltaWaterNLFrom500ms, retractMs: b.firstRetractHingeMs, breakLipMs: b.firstBreakLipMs, moveMs: b.firstMoveMs, lastIntakeMs: b.lastIntakeMs })) }, null, 2))
