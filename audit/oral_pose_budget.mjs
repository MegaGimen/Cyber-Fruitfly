// Same-state branching oral-pose & neural timeline on pool from ms=500.
// Separates poseAt (lagged contact geometry), lipLowMm, physical/chemical lip
// contact, wet transitions (including re-contact under noPharynxCollaterals),
// mouth residual volume, and central oral motor/interneuron pools.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { mealNL } from '../endocrine/hydration.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const TYPES = ['LB3a', 'GNG054', 'GNG252', 'GNG015', 'GNG089', 'GNG458', 'MN9', 'MN7', 'MN6', 'MN4a', 'MN4b']
const makeBase = () => ({ w: new CandidateRoom(prepare('pool')) })
const base = makeBase()
for (let k = 0; k < 50; k++) base.w.step()
assert.equal(base.w.ms, 500)
const snap = saveCandidate(base, 'pool-500-pose')

function runArm(name, cut, steps, keepTimes) {
  const state = restoreCandidate(snap, makeBase, 'pool-500-pose')
  const w = state.w, a = w.flies[0], c = a.thirstCandidate.circuit
  Object.assign(w.cut, cut)
  const idsByType = Object.fromEntries(TYPES.map((t) => {
    const ids = c.g.byType.get(t)
    assert.ok(ids && ids.length > 0, `missing type ${t}`)
    return [t, ids]
  }))
  const meanOf = (t) => idsByType[t].reduce((s, i) => s + c.v[i], 0) / idsByType[t].length

  let prevWet = Math.max(...a.stimulus.waterLips) > 0.05
  const wetTransitions = []
  const rows = []
  const snapRow = () => {
    const s = a.stimulus, m = a.brain.mouth, j = a.jaw.last
    const lipLowMm = j?.points?.length ? Math.min(...j.points.map((p) => p[2])) : null
    const row = {
      ms: w.ms,
      poseAt: j?.ms ?? null,
      wet: Math.max(...s.waterLips) > 0.05,
      physLip: Math.max(...s.lipTouch) > 0,
      lipLowMm: r(lipLowMm, 4),
      hinge: r(m.hinge, 3),
      labMean: r(0.5 * (m.lab[0] + m.lab[1]), 3),
      pump: r(m.pump, 3),
      mouthVolNL: r(a.digest.volume * mealNL, 3),
      waterNL: r(a.stats.waterNL, 3),
      speed: r(a.speed, 4),
    }
    for (const t of TYPES) row[t] = r(meanOf(t), 3)
    rows.push(row)
  }

  for (let k = 0; k < steps; k++) {
    w.step()
    const wet = Math.max(...a.stimulus.waterLips) > 0.05
    if (wet !== prevWet) wetTransitions.push([w.ms, wet])
    prevWet = wet
    if (keepTimes.has(w.ms)) snapRow()
  }
  return { name, cut, endWaterNL: r(a.stats.waterNL, 3), wetTransitions, rows }
}

const intactTimes = new Set([550, 560, 570, 580, 590, 600, 610, 620, 630, 640, 650, 700, 720, 750])
const noPhTimes = new Set([550, 600, 700, 800, 840, 850, 890, 900, 1000, 1200, 1340, 1350, 1400, 1450, 1460, 1500])

const arms = [
  runArm('intact', {}, 25, intactTimes),
  runArm('noPharynxCollaterals', { noPharynxCollaterals: true }, 100, noPhTimes),
]

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  branchPointMs: 500,
  arms,
}
const dest = process.argv[2] ?? 'results/audit/phase15cc_oral_pose.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, gitHead: out.gitHead, transitions: arms.map((x) => ({ name: x.name, endWaterNL: x.endWaterNL, wetTransitions: x.wetTransitions })) }, null, 2))
