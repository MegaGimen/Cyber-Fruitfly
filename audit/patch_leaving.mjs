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
  let leftDwellTicks = 0
  let footSweetTicks = 0
  let lipSweetTicks = 0
  let visitedLeft = false
  let leftAfterContact = false
  let wasNear = false
  for (let i = 0; i < steps; i++) {
    w.step()
    const dLeft = Math.hypot(a.x - leftDish.x, a.y - leftDish.y) - (leftDish.r ?? 0)
    const isNear = dLeft <= 3.5
    if (isNear) {
      leftDwellTicks++
      visitedLeft = true
    } else if (wasNear && visitedLeft) {
      leftAfterContact = true
    }
    wasNear = isNear
    const tars = a.stimulus.tarsal
    if (tars && Math.max(tars[0], tars[1], tars[2], tars[3], tars[4], tars[5]) > 0.05) footSweetTicks++
    if ((a.stimulus.sweet ?? 0) > 0.05) lipSweetTicks++
  }
  const leftDwellS = +(leftDwellTicks * 0.01).toFixed(2)
  const footSweetS = +(footSweetTicks * 0.01).toFixed(2)
  const waterNL = +a.stats.waterNL.toFixed(3)
  const drank = waterNL > 0.1
  let outcome = 'neverVisitedLeft'
  if (visitedLeft) {
    if (leftDwellS >= 25 && !drank) outcome = 'prolongedDwell'
    else if (leftAfterContact && drank) outcome = 'contactedAndLeftToDrink'
    else if (leftAfterContact && !drank) outcome = 'contactedAndLeftDry'
    else if (drank) outcome = 'visitedAndDrank'
    else outcome = 'visitedDry'
  }
  return {
    seed,
    stratum,
    visitedLeft,
    leftDwellS,
    footSweetS,
    lipSweetS: +(lipSweetTicks * 0.01).toFixed(2),
    waterNL,
    foodNL: +a.stats.foodNL.toFixed(3),
    drank,
    outcome,
  }
}

function summarize(rows) {
  const count = (k) => rows.filter((r) => r.outcome === k).length
  const mean = (fn) => +(rows.reduce((s, r) => s + fn(r), 0) / Math.max(1, rows.length)).toFixed(3)
  return {
    n: rows.length,
    drankCount: rows.filter((r) => r.drank).length,
    neverVisitedLeft: count('neverVisitedLeft'),
    contactedAndLeftToDrink: count('contactedAndLeftToDrink'),
    contactedAndLeftDry: count('contactedAndLeftDry'),
    prolongedDwell: count('prolongedDwell'),
    meanLeftDwellS: mean((r) => r.leftDwellS),
    meanFootSweetS: mean((r) => r.footSweetS),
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
          `[patch_leaving] ${stratum.padEnd(8)} seed=${seed} old(w=${o.waterNL.toFixed(1)},L=${o.leftDwellS.toFixed(1)}s,ft=${o.footSweetS.toFixed(1)}s,${o.outcome}) new(w=${n.waterNL.toFixed(1)},L=${n.leftDwellS.toFixed(1)}s,ft=${n.footSweetS.toFixed(1)}s,${n.outcome})`,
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
