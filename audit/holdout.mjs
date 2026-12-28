// Post-commit independent holdout verification for frozen Priority 1-2 commit.
// Do NOT tune parameters after inspecting these results!
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { IntegratedRoom } from '../integrated/room.mjs'
import { CandidateRoom, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

import { frozenHistory, checkSeedsAgainstHistory, PHASE8_SWAPPED_SEEDS } from './holdout_integrity.mjs'
export { PHASE8_SWAPPED_SEEDS }

function loadFrozenSeeds(relPath, expectedLen = 10) {
  const data = JSON.parse(readFileSync(new URL(relPath, import.meta.url), 'utf8'))
  const seeds = data.seeds
  assert.ok(Array.isArray(seeds) && seeds.length === expectedLen, `${relPath}: expected ${expectedLen} seeds`)
  assert.equal(new Set(seeds).size, seeds.length, `${relPath}: duplicate seeds`)
  return seeds
}
// Historical cohorts are loaded ONLY from archived result files (never hardcoded unseen arrays).
export const COHORTS = {
  reg3d0da75: loadFrozenSeeds('../results/audit/phase7_reg3d0da75.json'),
  phase7: loadFrozenSeeds('../results/audit/phase7_holdout.json'),
  phase8: loadFrozenSeeds('../results/audit/phase8_holdout.json'),
  // NOTE: phase9_holdout.json shared 3 seeds (519227, 573851, 592063) with phase6_holdout.json.
  // Retained strictly as a mixed historical sample, NOT an independent unseen holdout.
  phase9_mixed: loadFrozenSeeds('../results/audit/phase9_holdout.json'),
  ...Object.fromEntries([10,11,12,13,14].map(n=>['phase'+n,loadFrozenSeeds('../results/audit/phase'+n+'_holdout.json')])),

}
export const DEFAULT_HOLDOUT_SEEDS = COHORTS.reg3d0da75
const manifestIdx = process.argv.indexOf('--manifest')
const manifestPath = manifestIdx >= 0 && process.argv[manifestIdx + 1] ? process.argv[manifestIdx + 1] : null
const manifestData = manifestPath ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null
if (manifestData) {
  const freeze = frozenHistory(manifestData)
  assert.equal(freeze.commit,execSync('git rev-parse HEAD',{encoding:'utf8'}).trim(),
    'Run simulations from the frozen checkout; use holdout_integrity.mjs to validate archives at a newer HEAD')
  assert.equal(manifestData.historicalSeedCountChecked,freeze.history.size)
  if (manifestData.historyDigest) assert.equal(manifestData.historyDigest,freeze.historyDigest)
  const seedAudit = checkSeedsAgainstHistory(manifestData.seeds, {history:freeze.history})
  assert.ok(
    seedAudit.clean,
    `holdout manifest contaminated or has duplicates: ${JSON.stringify({ duplicates: seedAudit.duplicates, collisions: seedAudit.collisions })}`,
  )
}
const cohortIdx = process.argv.indexOf('--cohort')
const cohortName = cohortIdx >= 0 && process.argv[cohortIdx + 1] ? process.argv[cohortIdx + 1] : 'reg3d0da75'
if (!manifestData && !process.argv.includes('--seeds') && !(cohortName in COHORTS)) {
  throw Error(`unknown --cohort=${cohortName}; expected one of ${Object.keys(COHORTS).join(',')}`)
}
const seedsIdx = process.argv.indexOf('--seeds')
export const HOLDOUT_SEEDS = manifestData
  ? manifestData.seeds
  : seedsIdx >= 0 && process.argv[seedsIdx + 1]
    ? process.argv[seedsIdx + 1].split(',').map(Number).filter(Number.isFinite)
    : COHORTS[cohortName]

function runThirstTrial(Room, variant, seed, { steps = 6000, mirror = false, shiftY = 0, sucroseMM = null, energy = null, water = null } = {}) {
  const cfg = prepare('thirstSolo')
  cfg.seed = seed
  if (shiftY !== 0) {
    cfg.food = cfg.food.map((d) => ({ ...d, y: d.y + shiftY }))
  }
  if (energy !== null) cfg.flies[0].energy = energy
  if (water !== null) cfg.flies[0].water = water
  if (sucroseMM !== null) {
    for (const d of cfg.food) {
      if (!d.water) {
        d.molarity = sucroseMM / 1000
        d.sweetness = sucroseMM > 0 ? 1 : 0
        if (sucroseMM === 0) d.nutrition = 0
      }
    }
  }
  const mirroredFields = []
  if (mirror) {
    cfg.flies = cfg.flies.map((f) => ({ ...f, y: -f.y, yaw: -f.yaw }))
    mirroredFields.push('flies.y', 'flies.yaw')
    cfg.food = cfg.food.map((d) => ({ ...d, y: -d.y }))
    mirroredFields.push('food.y')
    if (cfg.boxes?.length) {
      cfg.boxes = cfg.boxes.map((b) => ({ ...b, bottom: -b.top, top: -b.bottom }))
      mirroredFields.push('boxes.bottom', 'boxes.top')
    }
  }
  const w = new Room(cfg)
  const a = w.flies[0]
  const startWater = a.thermal.water
  const startEnergy = a.e
  const nearMs = [0, 0, 0]
  let leftVisits = 0
  let lastNear = false
  let firstWaterMs = null
  let peakISN = 0
  let peakBiT = 0
  let peakMN9 = 0

  for (let i = 0; i < steps; i++) {
    w.step()
    for (let j = 0; j < 3; j++) {
      const f = w.food[j]
      const inside = Math.hypot(a.x - f.x, a.y - f.y) <= f.r + 3 && a.z < 1
      if (inside) nearMs[j] += 10
      if (j === 1) {
        if (inside && !lastNear) leftVisits++
        lastNear = inside
      }
    }
    if (a.stats.waterNL > 0) firstWaterMs ??= w.ms
    const o = a.thirstCandidate?.circuit
    if (o) {
      if (o.isnActivity > peakISN) peakISN = o.isnActivity
      if (o.bitActivity > peakBiT) peakBiT = o.bitActivity
      if (o.mn9 > peakMN9) peakMN9 = o.mn9
    }
  }
  assert.ok(w.maxError < 1e-5, `holdout ${variant}/${seed} maxError=${w.maxError}`)
  const row = {
    seed,
    variant,
    mirror,
    mirroredFields,
    nearMs,
    waterNL: +a.stats.waterNL.toFixed(4),
    foodNL: +a.stats.foodNL.toFixed(4),
    dWater: +(a.thermal.water - startWater).toFixed(5),
    dEnergy: +(a.e - startEnergy).toFixed(5),
    firstWaterMs,
    leftVisits,
    leftLeftDish: leftVisits > 0 && !lastNear,
    peakISN: +peakISN.toFixed(4),
    peakBiT: +peakBiT.toFixed(4),
    peakMN9: +peakMN9.toFixed(4),
    runtimeDish1: {
      molarity: w.food[1].molarity ?? null,
      sweetness: w.food[1].sweetness,
      aqueous: +w.food[1].aqueous.toFixed(5),
    },
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}

function summarizePairs(pairs) {
  const mean = (arr) => arr.reduce((s, x) => s + x, 0) / (arr.length || 1)
  return {
    n: pairs.length,
    oldDrankCount: pairs.filter((p) => p.old.waterNL > 0).length,
    newDrankCount: pairs.filter((p) => p.new.waterNL > 0).length,
    improved: pairs.filter((p) => !(p.old.waterNL > 0) && p.new.waterNL > 0).length,
    degraded: pairs.filter((p) => p.old.waterNL > 0 && !(p.new.waterNL > 0)).length,
    bothDrank: pairs.filter((p) => p.old.waterNL > 0 && p.new.waterNL > 0).length,
    bothDry: pairs.filter((p) => !(p.old.waterNL > 0) && !(p.new.waterNL > 0)).length,
    oldMeanWaterNL: +mean(pairs.map((p) => p.old.waterNL)).toFixed(3),
    newMeanWaterNL: +mean(pairs.map((p) => p.new.waterNL)).toFixed(3),
    oldMeanLeftDwellS: +(mean(pairs.map((p) => p.old.nearMs[1])) / 1000).toFixed(3),
    newMeanLeftDwellS: +(mean(pairs.map((p) => p.new.nearMs[1])) / 1000).toFixed(3),
    neverVisitedLeftNew: pairs.filter((p) => p.new.leftVisits === 0).map((p) => p.seed),
    neverVisitedLeftOld: pairs.filter((p) => p.old.leftVisits === 0).map((p) => p.seed),
  }
}

function runHygroUnitChecks() {
  const probe = (thirst, cut = {}, hum = [80.0, 55.0]) => {
    const c = new UnifiedLocalCircuit()
    const s = { thirst, humidity: hum }
    for (let i = 0; i < 40; i++) c.step(s, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, cut, 0.01)
    return { turn: +c.dna02Turn.toFixed(5), rawDiff: +c.dna02Diff.toExponential(3) }
  }
  const res = {
    thirstyMoist: probe(0.9, {}, [80.0, 55.0]),
    hydratedWet: probe(0.0, {}, [85.0, 60.0]),
    dryAir: probe(0.5, {}, [20.0, 50.0]),
    cutHygro: probe(0.9, { hygro: true }, [80.0, 55.0]),
    cutVP_PN: probe(0.9, { VP_PN: true }, [80.0, 55.0]),
    cutDNa02: probe(0.9, { DNa02: true }, [80.0, 55.0]),
  }
  const checks = {
    thirstyAttractsMoist: res.thirstyMoist.turn > 0,
    hydratedAvoidsWet: res.hydratedWet.turn < 0,
    dryAvoidsLeft: res.dryAir.turn < 0,
    cutHygroZero: Math.abs(res.cutHygro.turn) < 1e-4,
    cutVP_PNZero: Math.abs(res.cutVP_PN.turn) < 1e-4,
    cutDNa02Zero: res.cutDNa02.turn === 0,
  }
  return { res, checks, allPassed: Object.values(checks).every(Boolean) }
}

const outIdx = process.argv.indexOf('--out')
const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null

let gitHead = 'unknown'
let gitDirty = null
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
    encoding: 'utf8',
  }).trim()
  gitDirty = st.length > 0
} catch {}
const candidateSha256 = createHash('sha256')
  .update(readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url)))
  .digest('hex')
const circuitSha256 = createHash('sha256')
  .update(readFileSync(new URL('../thirst_circuit/circuit.json', import.meta.url)))
  .digest('hex')

console.log(`=== holdout (frozen gitHead=${gitHead} dirty=${gitDirty}) ===`)
const hygroUnit = runHygroUnitChecks()
console.log('[hygro_unit]', JSON.stringify(hygroUnit))

const holdoutPairs = []
for (const seed of HOLDOUT_SEEDS) {
  const o = runThirstTrial(IntegratedRoom, 'old', seed)
  const n = runThirstTrial(CandidateRoom, 'new', seed)
  holdoutPairs.push({ seed, old: o, new: n })
  console.log(
    `[holdout] seed=${seed} old(w=${o.waterNL.toFixed(1).padStart(5)},L=${(o.nearMs[1] / 1000).toFixed(1).padStart(4)}s,v=${o.leftVisits}) new(w=${n.waterNL.toFixed(1).padStart(5)},L=${(n.nearMs[1] / 1000).toFixed(1).padStart(4)}s,v=${n.leftVisits})`,
  )
}
const holdoutSummary = summarizePairs(holdoutPairs)
console.log('[holdout] summary:', JSON.stringify(holdoutSummary))

const mirrorRows = []
const mirrorSeeds = manifestData?.mirrorSeeds ?? [4119, 104729, HOLDOUT_SEEDS[0]]
for (const seed of mirrorSeeds) {
  const r = runThirstTrial(CandidateRoom, 'new', seed, { mirror: true })
  mirrorRows.push(r)
  console.log(`[mirror] seed=${seed} fields=${r.mirroredFields.join(',')} nearS=[${r.nearMs.map((x) => (x / 1000).toFixed(1)).join(',')}] w=${r.waterNL} f=${r.foodNL}`)
}

const layoutVariants = []
if (Array.isArray(manifestData?.layoutShifts)) {
  for (const shiftY of manifestData.layoutShifts) {
    const r = runThirstTrial(CandidateRoom, 'new', HOLDOUT_SEEDS[0], { steps: 3000, shiftY })
    layoutVariants.push({ shiftY, foodNL: r.foodNL, waterNL: r.waterNL, nearMs: r.nearMs })
    console.log(`[layout] shiftY=${shiftY} f=${r.foodNL} w=${r.waterNL}`)
  }
}

const sucroseSweep = []
const sucroseList = manifestData?.sucroseConcentrations ?? [0, 50, 100, 300, 700, 1000]
for (const mM of sucroseList) {
  const r = runThirstTrial(CandidateRoom, 'new', HOLDOUT_SEEDS[0], { steps: 3000, sucroseMM: mM })
  sucroseSweep.push({ mM, ...r.runtimeDish1, foodNL: r.foodNL, waterNL: r.waterNL, nearMs: r.nearMs })
  console.log(`[sucrose] ${String(mM).padStart(4)}mM sw=${r.runtimeDish1.sweetness} aq=${r.runtimeDish1.aqueous.toFixed(4)} f=${r.foodNL} w=${r.waterNL}`)
}

const stateGrid = []
for (const energy of [0.25, 0.58, 0.89]) {
  for (const water of [0.59, 0.72, 0.85]) {
    const r = runThirstTrial(CandidateRoom, 'new', HOLDOUT_SEEDS[0], { steps: 3000, energy, water })
    stateGrid.push({
      energy,
      water,
      foodNL: r.foodNL,
      waterNL: r.waterNL,
      peakISN: r.peakISN,
      peakBiT: r.peakBiT,
      peakMN9: r.peakMN9,
      dWater: r.dWater,
      dEnergy: r.dEnergy,
    })
    console.log(`[grid] E=${energy} W=${water} f=${r.foodNL.toFixed(1)} w=${r.waterNL.toFixed(1)} ISN=${r.peakISN} BiT=${r.peakBiT} MN9=${r.peakMN9}`)
  }
}

const report = {
  gitHead,
  gitDirty,
  cohort: manifestData ? (manifestData.name ?? 'unseen_manifest') : seedsIdx >= 0 ? 'custom' : cohortName,
  manifestPath,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  seeds: HOLDOUT_SEEDS,
  hygroUnit,
  holdoutSummary,
  holdoutPairs,
  mirrorRows,
  layoutVariants,
  sucroseSweep,
  stateGrid,
}

if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
