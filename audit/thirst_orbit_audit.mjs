// Decomposed audit of thirstSolo sugar-dish orbiting, pure-water hydration,
// pool drinking, dropHalf, life, paired priorPpk28Tail controls, and unseen holdouts.
// Fixes all telemetry bugs found in independent-15ca review:
// - Array reads for s.waterLips, s.tarsal, s.lipTouch, m.lab[0/1]
// - cropPeakNL = max(a.digest.crop * mealNL)
// - Active neural reads directly from c.v via c.g.byType (assert non-empty)
// - Per-dish pure flag, longest continuous dwell, signed/abs angle directionality
// - Self-check positive/negative controls at start
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { prepare as prepareCatalog } from '../integrated/room_catalog.mjs'
import { mealNL } from '../endocrine/hydration.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const TRACKED_TYPES = ['LB3a', 'LB3b', 'GNG089', 'GNG015', 'GNG054', 'GNG252', 'GNG458', 'MN9', 'MN7', 'MN6']

function mirrorCfg(base) {
  const c = structuredClone(base)
  for (const f of c.food ?? []) f.y = -f.y
  for (const b of c.boxes ?? []) {
    const t = b.top
    b.top = -b.bottom
    b.bottom = -t
  }
  for (const fl of c.flies ?? []) {
    fl.y = -fl.y
    fl.yaw = -fl.yaw
  }
  return c
}

function makeThirstCfg(seed, { mirror = false, sugarMM = null, water = null, energy = null, waterOnly = false, emptyDishes = false } = {}) {
  let cfg = prepare('thirstSolo')
  cfg.seed = seed
  if (mirror) cfg = mirrorCfg(cfg)
  if (sugarMM !== null) {
    for (const f of cfg.food) {
      if (!f.water) f.molarity = sugarMM / 1000
    }
  }
  if (waterOnly) {
    for (const f of cfg.food) {
      f.water = true
      delete f.molarity
      f.protein = 0
      f.aroma = 0
    }
  }
  if (emptyDishes) cfg.food = []
  if (water !== null) cfg.flies[0].water = water
  if (energy !== null) cfg.flies[0].energy = energy
  return cfg
}

function runCase(label, cfg, ticks, cut = {}) {
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const startWater = a.thermal.water
  const startEnergy = a.e
  let minWater = startWater, maxWater = startWater, cropPeakNL = 0
  let firstWaterIntakeMs = null, lastWaterIntakeMs = null
  let firstFoodIntakeMs = null, lastFoodIntakeMs = null

  const typeIdx = {}
  const peaks = {}
  for (const t of TRACKED_TYPES) {
    const ids = c.g.byType.get(t)
    assert.ok(ids && ids.length > 0, `missing neural type ${t} in graph`)
    typeIdx[t] = ids
    peaks[t] = 0
  }
  const meanOf = (t) => {
    const ids = typeIdx[t]
    let s = 0
    for (let i = 0; i < ids.length; i++) s += c.v[ids[i]]
    return s / ids.length
  }

  if (label.includes('allWater')) {
    for (const d of w.food) {
      assert.equal(d.pure, true, `${label}: dish must be pure water`)
      assert.equal(d.sweetness, 0, `${label}: dish sweetness must be 0`)
      assert.equal(d.protein, 0, `${label}: dish protein must be 0`)
      assert.equal(d.aroma, 0, `${label}: dish aroma must be 0`)
    }
  }

  const dishes = w.food.map((d, idx) => ({
    idx,
    x: d.x,
    y: d.y,
    r: d.r,
    pure: !!d.pure,
    molarityMM: d.pure ? 0 : Math.round((d.molarity ?? 0) * 1000),
    sweetness: d.sweetness ?? 0,
    protein: d.protein ?? 0,
    aroma: d.aroma ?? 0,
    startAmount: d.amount,
    minDistCenter: 1e6,
    dwellTicks: 0,
    curBoutTicks: 0,
    longestBoutTicks: 0,
    visits: 0,
    leaves: 0,
    revisits: 0,
    inZone: false,
    prevAngle: null,
    curBoutNet: 0,
    curBoutMin: 0,
    curBoutMax: 0,
    visitTurns: [],
    absAngleRad: 0,
    netAngleRad: 0,
  }))

  const obs = {
    waterFootMs: 0,
    waterLipMs: 0,
    sugarFootMs: 0,
    sugarLipMs: 0,
    physicalLipMs: 0,
    labOpenWithWaterLipMs: 0,
    labOpenWithSugarLipMs: 0,
    pumpDriveWithWaterLipMs: 0,
    pumpDriveWithSugarLipMs: 0,
    proboscisExtWithWaterMs: 0,
    proboscisExtWithSugarMs: 0,
  }

  for (let t = 0; t < ticks; t++) {
    const prevW = a.stats.waterNL
    const prevF = a.stats.foodNL
    w.step()
    const bw = a.thermal.water
    if (bw < minWater) minWater = bw
    if (bw > maxWater) maxWater = bw
    const cropNL = a.digest.crop * mealNL
    if (cropNL > cropPeakNL) cropPeakNL = cropNL

    if (a.stats.waterNL > prevW + 1e-12) { firstWaterIntakeMs ??= w.ms; lastWaterIntakeMs = w.ms }
    if (a.stats.foodNL > prevF + 1e-12) { firstFoodIntakeMs ??= w.ms; lastFoodIntakeMs = w.ms }

    for (const d of dishes) {
      const dx = a.x - d.x, dy = a.y - d.y
      const distCenter = Math.hypot(dx, dy)
      if (distCenter < d.minDistCenter) d.minDistCenter = distCenter
      const inside = distCenter <= d.r + 4 && a.z < 1
      if (inside) {
        d.dwellTicks++
        d.curBoutTicks++
        if (d.curBoutTicks > d.longestBoutTicks) d.longestBoutTicks = d.curBoutTicks
        if (!d.inZone) {
          if (d.visits > 0) d.revisits++
          d.visits++
          d.curBoutNet = 0
          d.curBoutMin = 0
          d.curBoutMax = 0
        }
        const ang = Math.atan2(dy, dx)
        if (d.prevAngle !== null) {
          let da = ang - d.prevAngle
          while (da > Math.PI) da -= 2 * Math.PI
          while (da < -Math.PI) da += 2 * Math.PI
          d.absAngleRad += Math.abs(da)
          d.netAngleRad += da
          d.curBoutNet += da
          if (d.curBoutNet < d.curBoutMin) d.curBoutMin = d.curBoutNet
          if (d.curBoutNet > d.curBoutMax) d.curBoutMax = d.curBoutNet
        }
        d.prevAngle = ang
      } else if (d.inZone) {
        d.leaves++
        d.visitTurns.push({
          dwellS: r(d.curBoutTicks * 0.01, 2),
          netTurns: r(d.curBoutNet / (2 * Math.PI), 4),
          spanTurns: r((d.curBoutMax - d.curBoutMin) / (2 * Math.PI), 4),
        })
        d.curBoutTicks = 0
        d.prevAngle = null
      }
      d.inZone = inside
    }

    const s = a.stimulus, m = a.brain.mouth
    const waterLip = Math.max(...s.waterLips) > 0.05
    const sugarFoot = Math.max(...s.tarsal) > 0.05
    const waterFoot = s.waterFoot > 0.05
    const sugarLip = s.sweet > 0.05
    const physLip = Math.max(...s.lipTouch) > 0
    const labOpen = 0.5 * (m.lab[0] + m.lab[1]) > 0.15
    const ext = m.hinge > 0.2
    const pump = m.pump > 0.1

    if (waterFoot) obs.waterFootMs += 10
    if (waterLip) obs.waterLipMs += 10
    if (sugarFoot) obs.sugarFootMs += 10
    if (sugarLip) obs.sugarLipMs += 10
    if (physLip) obs.physicalLipMs += 10
    if (labOpen && waterLip) obs.labOpenWithWaterLipMs += 10
    if (labOpen && sugarLip) obs.labOpenWithSugarLipMs += 10
    if (pump && waterLip) obs.pumpDriveWithWaterLipMs += 10
    if (pump && sugarLip) obs.pumpDriveWithSugarLipMs += 10
    if (ext && (waterFoot || waterLip)) obs.proboscisExtWithWaterMs += 10
    if (ext && (sugarFoot || sugarLip)) obs.proboscisExtWithSugarMs += 10

    for (const k of TRACKED_TYPES) {
      const val = meanOf(k)
      if (val > peaks[k]) peaks[k] = val
    }
  }

  // Flush any in-progress dish visits at end of trial
  for (const d of dishes) {
    if (d.inZone && d.curBoutTicks > 0) {
      d.visitTurns.push({
        dwellS: r(d.curBoutTicks * 0.01, 2),
        netTurns: r(d.curBoutNet / (2 * Math.PI), 4),
        spanTurns: r((d.curBoutMax - d.curBoutMin) / (2 * Math.PI), 4),
      })
    }
  }

  const waterNL = a.stats.waterNL
  const foodNL = a.stats.foodNL
  const endWater = a.thermal.water
  const endMouthResidualNL = a.digest.volume * mealNL
  const hasPureDish = dishes.some((d) => d.pure)
  const waterDishVisited = dishes.some((d) => d.pure && d.visits > 0)
  const sugarDwellS = dishes.filter((d) => !d.pure).reduce((s, d) => s + d.dwellTicks, 0) * 0.01

  let classification = 'neutral'
  if (dishes.length === 0) classification = 'noDishes'
  else if (!hasPureDish) classification = 'sugarOnlyScene'
  else if (waterNL > 0.5) classification = 'drankPureWater'
  else if (foodNL > 1 && endWater > startWater) classification = 'hydratedViaSugar'
  else if (waterDishVisited && waterNL <= 0.5) classification = 'passedWaterUndrunk'
  else if (sugarDwellS > 20 && endWater < 0.6) classification = 'trappedNearSugarDehydrated'

  const roundedPeaks = Object.fromEntries(TRACKED_TYPES.map((k) => [k, r(peaks[k], 3)]))
  globalThis.gc?.()

  return {
    label,
    ticks,
    simSeconds: ticks * 0.01,
    cut,
    alive: a.alive,
    startWater: r(startWater, 4),
    minWater: r(minWater, 4),
    endWater: r(endWater, 4),
    maxWater: r(maxWater, 4),
    deltaWater: r(endWater - startWater, 4),
    startEnergy: r(startEnergy, 4),
    endEnergy: r(a.e, 4),
    foodNL: r(foodNL, 3),
    waterNL: r(waterNL, 3),
    endMouthResidualNL: r(endMouthResidualNL, 3),
    cropPeakNL: r(cropPeakNL, 3),
    firstWaterIntakeMs,
    lastWaterIntakeMs,
    firstFoodIntakeMs,
    lastFoodIntakeMs,
    classification,
    observationsMs: obs,
    neuralPeaks: roundedPeaks,
    dishes: dishes.map((d, i) => ({
      idx: d.idx,
      type: d.pure ? 'water' : `sugar_${d.molarityMM}mM`,
      pure: d.pure,
      molarityMM: d.molarityMM,
      sweetness: d.sweetness,
      protein: d.protein,
      aroma: d.aroma,
      amountDrawn: r(d.startAmount - w.food[i].amount, 5),
      minDistCenterMm: r(d.minDistCenter, 2),
      crossedCenter: d.minDistCenter < 2.0,
      totalDwellS: r(d.dwellTicks * 0.01, 2),
      longestContinuousDwellS: r(d.longestBoutTicks * 0.01, 2),
      visits: d.visits,
      leaves: d.visits > 0 ? d.leaves : 0,
      revisits: d.revisits,
      maxContinuousSpanTurns: d.visitTurns.length ? Math.max(...d.visitTurns.map((v) => v.spanTurns)) : 0,
      visitTurns: d.visitTurns,
      absAngleRad: r(d.absAngleRad, 2),
      netSignedAngleRad: r(d.netAngleRad, 2),
      directionality: d.absAngleRad > 0.1 ? r(Math.abs(d.netAngleRad) / d.absAngleRad, 3) : 0,
    })),
  }
}

// Positive & negative self-checks before running the full cohort
const posCheck = runCase('selfcheck_pool_6s', prepare('pool'), 600, {})
assert.ok(posCheck.observationsMs.waterLipMs > 300, `selfcheck waterLipMs=${posCheck.observationsMs.waterLipMs}`)
assert.ok(posCheck.observationsMs.labOpenWithWaterLipMs > 300, `selfcheck labOpenWithWaterLipMs=${posCheck.observationsMs.labOpenWithWaterLipMs}`)
assert.ok(posCheck.waterNL > 3, `selfcheck waterNL=${posCheck.waterNL}`)
assert.ok(posCheck.cropPeakNL > 1, `selfcheck cropPeakNL=${posCheck.cropPeakNL}`)
assert.ok(posCheck.neuralPeaks.LB3a > 0.8 && posCheck.neuralPeaks.MN9 > 0.7, `selfcheck peaks=${JSON.stringify(posCheck.neuralPeaks)}`)

const negCheck = runCase('selfcheck_noDishes_5s', makeThirstCfg(4119, { emptyDishes: true }), 500, {})
assert.equal(negCheck.waterNL, 0)
assert.equal(negCheck.foodNL, 0)
assert.equal(negCheck.observationsMs.waterLipMs, 0)

const cases = [
  ['thirstSolo_4119', makeThirstCfg(4119), 6000, {}],
  ['thirstSolo_4119_priorPpk28Tail', makeThirstCfg(4119), 6000, { priorPpk28Tail: true }],
  ['thirstSolo_319421', makeThirstCfg(319421), 6000, {}],
  ['thirstSolo_319421_priorPpk28Tail', makeThirstCfg(319421), 6000, { priorPpk28Tail: true }],
  ['thirstSolo_4119_mirror', makeThirstCfg(4119, { mirror: true }), 6000, {}],
  ['thirstSolo_319421_mirror', makeThirstCfg(319421, { mirror: true }), 6000, {}],
  ['thirstSolo_dev_419023', makeThirstCfg(419023), 6000, {}],
  ['thirstSolo_dev_523007', makeThirstCfg(523007), 6000, {}],
  ['thirstSolo_dev_631019', makeThirstCfg(631019), 6000, {}],
  ['thirstSolo_dev_743027', makeThirstCfg(743027), 6000, {}],
  ['thirstSolo_new_811031', makeThirstCfg(811031), 6000, {}],
  ['thirstSolo_new_863047', makeThirstCfg(863047), 6000, {}],
  ['thirstSolo_new_919057', makeThirstCfg(919057), 6000, {}],
  ['thirstSolo_new_971063', makeThirstCfg(971063), 6000, {}],
  ['pool_default_30s', prepare('pool'), 3000, {}],
  ['pool_priorMouthTouch_30s', prepare('pool'), 3000, { priorMouthTouch: true }],
  ['pool_localConductance_30s', prepare('pool'), 3000, { localConductance: true }],
  ['pool_fullConductance_30s', prepare('pool'), 3000, { fullConductance: true }],
  ['dropHalf_default_30s', prepare('dropHalf'), 3000, {}],
  ['life_default_60s', prepareCatalog('life'), 6000, {}],
  ['state_4119_hungryOnly', makeThirstCfg(4119, { energy: 0.35, water: 0.95 }), 6000, {}],
  ['state_4119_thirstyOnly', makeThirstCfg(4119, { energy: 0.95, water: 0.55 }), 6000, {}],
  ['state_4119_hungryAndThirsty', makeThirstCfg(4119, { energy: 0.35, water: 0.55 }), 6000, {}],
  ['state_4119_sated', makeThirstCfg(4119, { energy: 0.95, water: 0.95 }), 6000, {}],
  ['conc_4119_0mM_allWater', makeThirstCfg(4119, { waterOnly: true }), 6000, {}],
  ['conc_4119_100mM', makeThirstCfg(4119, { sugarMM: 100 }), 6000, {}],
  ['ctrl_4119_noDishes', makeThirstCfg(4119, { emptyDishes: true }), 6000, {}],
]

const subsetIdx = process.argv.indexOf('--subset')
const subsetMode = subsetIdx >= 0 ? process.argv[subsetIdx + 1] : 'full'
const selectedCases =
  subsetMode === 'verify'
    ? cases.filter(([label]) =>
        [
          'thirstSolo_4119',
          'thirstSolo_319421',
          'conc_4119_0mM_allWater',
          'conc_4119_100mM',
          'dropHalf_default_30s',
          'pool_default_30s',
        ].includes(label),
      )
    : cases

const results = []
for (const [label, cfg, ticks, cut] of selectedCases) {
  const row = runCase(label, cfg, ticks, cut)
  results.push(row)
  console.log(`${label}: wNL=${row.waterNL} fNL=${row.foodNL} cropPk=${row.cropPeakNL} wLip=${row.observationsMs.waterLipMs}ms class=${row.classification}`)
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  subsetMode,
  selfChecks: { posPool6sPassed: true, negNoDishes5sPassed: true },
  scope: 'Fixed-telemetry audit with true raw waterOnly dish specs, per-visit unwrapped angular spans, residual mouth volume, and sugar-only classification.',
  results,
}
const positional = process.argv.slice(2).filter((a, i, arr) => a !== '--subset' && arr[i - 1] !== '--subset')
const dest = positional[0] ?? 'results/audit/phase15cc_thirst_verify.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(`Saved ${dest} (${results.length} cases)`)
