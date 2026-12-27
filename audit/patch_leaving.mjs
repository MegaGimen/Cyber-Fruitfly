// Phase 13 stratified unrewarded-patch leaving benchmark.
// Compares IntegratedRoom (baseline) vs CandidateRoom across TWO strata on identical seeds:
//   - central: standard thirstSolo starting pose
//   - nearLeft: thirsty fly placed near & facing the 1000 mM left juice dish (guarantees approach/tarsal contact)
// Reports neverVisitedLeft, contactedAndLeftToDrink, contactedAndLeftDry, prolongedDwell (>= 25 s),
// meanLeftDwellS, meanFootSweetS, and meanWaterNL. Zero per-seed tuning, zero forced drinking.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IntegratedRoom } from '../integrated/room.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'

function runStratumTrial(Room, seed, stratum, steps = 6000) {
  const cfg = prepare('thirstSolo')
  cfg.seed = seed
  if (stratum === 'nearLeft') {
    const leftDish = cfg.food.reduce((a, b) => (a.x < b.x ? a : b))
    cfg.flies[0] = {
      ...cfg.flies[0],
      x: leftDish.x + (leftDish.r ?? 2.5) + 2.5,
      y: leftDish.y,
      yaw: Math.PI,
    }
  }
  const w = new Room(cfg)
  const a = w.flies[0]
  const leftDish = w.food.reduce((d1, d2) => (d1.x < d2.x ? d1 : d2))
  const waterDish = w.food.find((d) => d.water) ?? w.food.reduce((d1, d2) => (d1.x > d2.x ? d1 : d2))
  const onDish = (dish, x, y, pad = 0) => (x - dish.x) ** 2 + (y - dish.y) ** 2 <= (dish.r + pad) ** 2
  const anyFootOnDish = (dish) => {
    const co = Math.cos(a.yaw), si = Math.sin(a.yaw)
    const legs = [[0.55, 0.35], [0.55, -0.35], [0, 0.5], [0, -0.5], [-0.55, 0.35], [-0.55, -0.35]]
    for (let k = 0; k < 6; k++) {
      const fx = a.x + co * legs[k][0] - si * legs[k][1]
      const fy = a.y + si * legs[k][0] + co * legs[k][1]
      if (onDish(dish, fx, fy, 0.0)) return true
    }
    return false
  }
  let leftDwellTicks = 0
  let leftFootTouchTicks = 0
  let leftLipTouchTicks = 0
  let waterTouchTicks = 0
  let firstLeftApproachSec = null
  let firstLeftFootTouchSec = null
  let firstLeftLipTouchSec = null
  let firstLeftLeaveAfterTouchSec = null
  let firstWaterTouchSec = null
  let firstWaterDrinkSec = null
  let leftRevisitCount = 0
  let prevWaterNL = a.stats.waterNL
  let prevFoodNL = a.stats.foodNL
  let leftFoodIntakeNL = 0
  let leftWaterIntakeNL = 0
  let wasNearLeft = false
  for (let i = 0; i < steps; i++) {
    w.step()
    const tSec = +(w.t).toFixed(2)
    const nearLeft = onDish(leftDish, a.x, a.y, 3.5)
    if (nearLeft) {
      leftDwellTicks++
      if (firstLeftApproachSec === null) firstLeftApproachSec = tSec
      if (!wasNearLeft && firstLeftFootTouchSec !== null && firstLeftLeaveAfterTouchSec !== null) leftRevisitCount++
    } else if (wasNearLeft && firstLeftFootTouchSec !== null && firstLeftLeaveAfterTouchSec === null) {
      firstLeftLeaveAfterTouchSec = tSec
    }
    wasNearLeft = nearLeft

    const leftFoot = anyFootOnDish(leftDish)
    const tars = a.stimulus.tarsal
    const hasTarsalSweet = Boolean(tars && Math.max(tars[0], tars[1], tars[2], tars[3], tars[4], tars[5]) > 0.05)
    if (leftFoot && hasTarsalSweet) {
      leftFootTouchTicks++
      if (firstLeftFootTouchSec === null) firstLeftFootTouchSec = tSec
    }
    if (onDish(leftDish, a.x, a.y, 1.0) && (a.stimulus.sweet ?? 0) > 0.05) {
      leftLipTouchTicks++
      if (firstLeftLipTouchSec === null) firstLeftLipTouchSec = tSec
    }
    const dFood = a.stats.foodNL - prevFoodNL
    const dWater = a.stats.waterNL - prevWaterNL
    if (dFood > 0 && onDish(leftDish, a.x, a.y, 1.5)) leftFoodIntakeNL += dFood
    if (dWater > 0) {
      if (onDish(leftDish, a.x, a.y, 1.5)) leftWaterIntakeNL += dWater
      if (firstWaterDrinkSec === null && onDish(waterDish, a.x, a.y, 1.5)) firstWaterDrinkSec = tSec
    }
    if (anyFootOnDish(waterDish)) {
      waterTouchTicks++
      if (firstWaterTouchSec === null) firstWaterTouchSec = tSec
    }
    prevFoodNL = a.stats.foodNL
    prevWaterNL = a.stats.waterNL
  }
  const leftDwellS = +(leftDwellTicks * 0.01).toFixed(2)
  const leftFootTouchS = +(leftFootTouchTicks * 0.01).toFixed(2)
  const waterNL = +a.stats.waterNL.toFixed(3)
  const drank = waterNL > 0.1
  const prolongedDwell = leftDwellS >= 25
  const orderedLeaveAndDrink =
    firstLeftFootTouchSec !== null &&
    firstLeftLeaveAfterTouchSec !== null &&
    firstWaterDrinkSec !== null &&
    firstLeftFootTouchSec < firstLeftLeaveAfterTouchSec &&
    firstLeftLeaveAfterTouchSec < firstWaterDrinkSec
  let outcome = 'neverTouchedLeft'
  if (firstLeftFootTouchSec !== null) {
    if (orderedLeaveAndDrink) outcome = 'touchedLeft_left_thenDrankWater'
    else if (firstLeftLeaveAfterTouchSec !== null) outcome = 'touchedLeft_left_noDrink'
    else outcome = 'touchedLeft_neverLeft'
  }
  return {
    seed,
    stratum,
    visitedLeft: firstLeftApproachSec !== null,
    firstLeftApproachSec,
    firstLeftFootTouchSec,
    firstLeftLipTouchSec,
    firstLeftLeaveAfterTouchSec,
    leftRevisitCount,
    leftDwellS,
    leftFootTouchS,
    leftLipTouchS: +(leftLipTouchTicks * 0.01).toFixed(2),
    leftFoodIntakeNL: +leftFoodIntakeNL.toFixed(3),
    leftWaterIntakeNL: +leftWaterIntakeNL.toFixed(3),
    firstWaterTouchSec,
    firstWaterDrinkSec,
    waterTouchS: +(waterTouchTicks * 0.01).toFixed(2),
    waterNL,
    foodNL: +a.stats.foodNL.toFixed(3),
    drank,
    prolongedDwell,
    orderedLeaveAndDrink,
    outcome,
  }
}

function summarize(rows) {
  const count = (k) => rows.filter((r) => r.outcome === k).length
  const mean = (fn) => +(rows.reduce((s, r) => s + fn(r), 0) / Math.max(1, rows.length)).toFixed(3)
  return {
    n: rows.length,
    drankCount: rows.filter((r) => r.drank).length,
    neverTouchedLeftCount: count('neverTouchedLeft'),
    orderedLeaveAndDrinkCount: count('touchedLeft_left_thenDrankWater'),
    touchedLeftAndLeftNoDrinkCount: count('touchedLeft_left_noDrink'),
    touchedLeftNeverLeftCount: count('touchedLeft_neverLeft'),
    prolongedDwellCount: rows.filter((r) => r.prolongedDwell).length,
    meanLeftDwellS: mean((r) => r.leftDwellS),
    meanLeftFootTouchS: mean((r) => r.leftFootTouchS),
    meanWaterNL: mean((r) => r.waterNL),
  }
}

export function runPatchLeaving(seeds, { quiet = false } = {}) {
  const strata = {}
  for (const stratum of ['central', 'nearLeft']) {
    const oldRows = []
    const newRows = []
    for (const seed of seeds) {
      const o = runStratumTrial(IntegratedRoom, seed, stratum, 6000)
      const n = runStratumTrial(CandidateRoom, seed, stratum, 6000)
      oldRows.push(o)
      newRows.push(n)
      if (!quiet) {
        console.log(
          `[patch_leaving] ${stratum.padEnd(8)} seed=${seed} old(w=${o.waterNL.toFixed(1)},L=${o.leftDwellS.toFixed(1)}s,ft=${o.leftFootTouchS.toFixed(1)}s,pDwell=${o.prolongedDwell},${o.outcome}) new(w=${n.waterNL.toFixed(1)},L=${n.leftDwellS.toFixed(1)}s,ft=${n.leftFootTouchS.toFixed(1)}s,pDwell=${n.prolongedDwell},${n.outcome})`,
        )
      }
      globalThis.gc?.()
    }
    strata[stratum] = {
      oldSummary: summarize(oldRows),
      newSummary: summarize(newRows),
      pairs: seeds.map((seed, i) => ({ seed, old: oldRows[i], new: newRows[i] })),
    }
    if (!quiet) {
      console.log(`[patch_leaving] ${stratum} SUMMARY old=${JSON.stringify(strata[stratum].oldSummary)} new=${JSON.stringify(strata[stratum].newSummary)}`)
    }
  }
  return { seeds, strata }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const mIdx = args.indexOf('--manifest')
  const sIdx = args.indexOf('--seeds')
  const outIdx = args.indexOf('--out')
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null
  const seeds = mIdx >= 0
    ? JSON.parse(readFileSync(args[mIdx + 1], 'utf8')).seeds
    : sIdx >= 0
      ? args[sIdx + 1].split(',').map(Number).filter(Number.isFinite)
      : [4119, 319421, 301037]
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    gitDirty =
      execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
        encoding: 'utf8',
      }).trim().length > 0
  } catch {}
  const res = runPatchLeaving(seeds)
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(
      outPath,
      JSON.stringify({ gitHead, gitDirty, timestamp: new Date().toISOString(), ...res }, null, 2) + '\n',
    )
    console.log('WROTE:', outPath)
  }
}
