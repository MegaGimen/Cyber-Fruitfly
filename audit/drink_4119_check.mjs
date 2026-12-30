// Phase 15CF regression check for thirstSolo seed 4119 pure-water drinking,
// leaving/revisiting, and volume ledger balance (matching independent-15ce/drink.mjs).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { mealNL } from '../endocrine/hydration.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

function runArm(name, cut) {
  const cfg = prepare('thirstSolo')
  cfg.seed = 4119
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const before = w.food.map((f) => f.amount)
  const visits = w.food.map((f) => ({ pure: f.pure, n: 0, longestMs: 0, current: 0, lipMs: 0 }))
  const initialWater = a.thermal.water
  let firstWaterMs = null
  for (let k = 0; k < 6000; k++) {
    w.step()
    if (a.stats.waterNL > 0) firstWaterMs ??= w.ms
    for (const [j, f] of w.food.entries()) {
      const v = visits[j]
      if (a.z < 1 && Math.hypot(a.x - f.x, a.y - f.y) <= f.r + 4) {
        if (!v.current) v.n++
        v.current += 10
        v.longestMs = Math.max(v.current, v.longestMs)
      } else {
        v.current = 0
      }
      if (a.jaw.last?.hit.includes(j)) v.lipMs += 10
    }
  }
  const drawn = w.food.map((f, i) => (before[i] - f.amount) * mealNL)
  const totalDrawn = drawn.reduce((s, x) => s + x, 0)
  const residual = a.digest.volume * mealNL
  const ingested = a.stats.waterNL + a.stats.foodNL
  const maxLedgerError = Math.abs(totalDrawn - ingested - residual)
  return {
    arm: name,
    cut,
    ms: w.ms,
    firstWaterMs,
    initialWater: r(initialWater, 6),
    endWater: r(a.thermal.water, 6),
    waterNL: r(a.stats.waterNL, 6),
    foodNL: r(a.stats.foodNL, 6),
    drawn: drawn.map((x) => r(x, 6)),
    residual: r(residual, 6),
    maxLedgerError,
    visits,
  }
}

const intact = runArm('intact', {})
const off = runArm('noLaunchCourt', { noLaunchCourt: true })

assert.ok(intact.waterNL > 3.5, `intact waterNL regressed: ${intact.waterNL}`)
assert.notEqual(intact.firstWaterMs, null, 'intact must drink water')
assert.ok(intact.visits[0].n >= 2, `intact sugar dish visits < 2: ${intact.visits[0].n}`)
assert.ok(intact.visits[2].n >= 2, `intact water dish visits < 2: ${intact.visits[2].n}`)
assert.ok(intact.maxLedgerError < 1e-9, `intact ledger imbalance: ${intact.maxLedgerError}`)
assert.ok(off.maxLedgerError < 1e-9, `off ledger imbalance: ${off.maxLedgerError}`)

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  seed: 4119,
  intact,
  off,
}
const dest = process.argv[2] ?? 'results/audit/phase15cf_drink_4119.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, intact: { waterNL: intact.waterNL, foodNL: intact.foodNL, firstWaterMs: intact.firstWaterMs, maxLedgerError: intact.maxLedgerError }, off: { waterNL: off.waterNL, foodNL: off.foodNL, firstWaterMs: off.firstWaterMs, maxLedgerError: off.maxLedgerError } }, null, 2))
