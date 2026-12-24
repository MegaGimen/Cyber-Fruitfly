// Criterion A: Matched-initial paired comparison vs fec83df (IntegratedRoom)
// on the frozen development seeds of thirstSolo (default 4119 + 10-seed cohort).
// Honest reporting: never counts unvisited left dish (leftVisits === 0) as leaving,
// and reports actual left-dish molarity (1000 mM, NOT 700 mM).
import { IntegratedRoom } from '../integrated/room.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

export const DEFAULT_SEED = 4119
export const COHORT_SEEDS = [10007, 15227, 21491, 28603, 35801, 42923, 50119, 61333, 72551, 88747]

function runTrial(Room, variant, seed, steps = 6000) {
  const cfg = prepare('thirstSolo')
  cfg.seed = seed
  const leftDishCfg = cfg.food[1]
  const leftDishMolarityMM =
    leftDishCfg?.molarity !== undefined
      ? Math.round(leftDishCfg.molarity * 1000)
      : leftDishCfg?.sucroseMM ?? null

  const w = new Room(cfg)
  const a = w.flies[0]
  const nearMs = [0, 0, 0]
  let firstWaterMs = null
  let leftVisits = 0
  let lastNear = false
  let longestLeftBoutMs = 0
  let bout = 0
  let lastExitMs = null

  for (let i = 1; i <= steps; i++) {
    w.step()
    for (let j = 0; j < 3; j++) {
      const f = w.food[j]
      const inside = Math.hypot(a.x - f.x, a.y - f.y) <= f.r + 3 && a.z < 1
      if (inside) nearMs[j] += 10
      if (j === 1) {
        if (inside && !lastNear) leftVisits++
        if (lastNear && !inside) lastExitMs = w.ms
        lastNear = inside
        bout = inside ? bout + 10 : 0
        if (bout > longestLeftBoutMs) longestLeftBoutMs = bout
      }
    }
    if (a.stats.waterNL > 0) firstWaterMs ??= w.ms
  }

  assert.ok(w.maxError < 1e-5, `matched ${variant}/${seed} maxError=${w.maxError}`)
  const row = {
    seed,
    variant,
    nearMs,
    waterNL: +a.stats.waterNL.toFixed(6),
    foodNL: +a.stats.foodNL.toFixed(6),
    bodyWater: +a.thermal.water.toFixed(6),
    firstWaterMs,
    leftVisits,
    lastExitMs,
    endedNearLeft: lastNear,
    leftLeftDish: leftVisits > 0 && !lastNear,
    longestLeftBoutMs,
    leftDishMolarityMM,
    alive: a.alive,
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}

function summarizePairs(pairs) {
  const n = pairs.length
  const oldDrankCount = pairs.filter((p) => p.old.waterNL > 0).length
  const newDrankCount = pairs.filter((p) => p.new.waterNL > 0).length
  const improved = pairs.filter((p) => !(p.old.waterNL > 0) && p.new.waterNL > 0).length
  const degraded = pairs.filter((p) => p.old.waterNL > 0 && !(p.new.waterNL > 0)).length
  const bothDrank = pairs.filter((p) => p.old.waterNL > 0 && p.new.waterNL > 0).length
  const bothDry = pairs.filter((p) => !(p.old.waterNL > 0) && !(p.new.waterNL > 0)).length
  const mean = (arr) => arr.reduce((s, x) => s + x, 0) / (arr.length || 1)
  return {
    n,
    oldDrankCount,
    newDrankCount,
    improved,
    degraded,
    bothDrank,
    bothDry,
    oldMeanWaterNL: +mean(pairs.map((p) => p.old.waterNL)).toFixed(3),
    newMeanWaterNL: +mean(pairs.map((p) => p.new.waterNL)).toFixed(3),
    oldMeanLeftDwellS: +(mean(pairs.map((p) => p.old.nearMs[1])) / 1000).toFixed(3),
    newMeanLeftDwellS: +(mean(pairs.map((p) => p.new.nearMs[1])) / 1000).toFixed(3),
    neverVisitedLeftSeedsNew: pairs.filter((p) => p.new.leftVisits === 0).map((p) => p.seed),
    neverVisitedLeftSeedsOld: pairs.filter((p) => p.old.leftVisits === 0).map((p) => p.seed),
    leftDishMolarityMM: pairs[0]?.old.leftDishMolarityMM ?? null,
  }
}

export function runMatched({ steps = 6000, quiet = false } = {}) {
  const allSeeds = [DEFAULT_SEED, ...COHORT_SEEDS]
  const pairs = []
  for (const seed of allSeeds) {
    const o = runTrial(IntegratedRoom, 'old', seed, steps)
    const n = runTrial(CandidateRoom, 'new', seed, steps)
    pairs.push({ seed, old: o, new: n })
    if (!quiet) {
      console.log(
        `[matched] seed=${String(seed).padStart(5)} old(w=${o.waterNL.toFixed(2).padStart(6)},L=${(o.nearMs[1] / 1000).toFixed(2).padStart(5)}s,v=${o.leftVisits}) new(w=${n.waterNL.toFixed(2).padStart(6)},L=${(n.nearMs[1] / 1000).toFixed(2).padStart(5)}s,v=${n.leftVisits})`,
      )
    }
  }

  const defaultPair = pairs[0]
  const cohortPairs = pairs.slice(1)
  const cohort = summarizePairs(cohortPairs)
  const checks = {
    default4119ReducedStuck: defaultPair.new.nearMs[1] < defaultPair.old.nearMs[1],
    cohortNoSevereRegression:
      cohort.newDrankCount >= cohort.oldDrankCount - 1 &&
      cohort.degraded <= cohort.improved + 1 &&
      cohort.newMeanWaterNL >= 0.5 * cohort.oldMeanWaterNL,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[matched] default4119:', JSON.stringify({ oldLeftS: defaultPair.old.nearMs[1] / 1000, newLeftS: defaultPair.new.nearMs[1] / 1000, oldWater: defaultPair.old.waterNL, newWater: defaultPair.new.waterNL }))
    console.log('[matched] cohort:', JSON.stringify(cohort))
    console.log('[matched] checks:', JSON.stringify(checks))
  }
  return { defaultPair, cohortPairs, cohort, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runMatched()
  if (!out.allPassed) process.exitCode = 1
}
