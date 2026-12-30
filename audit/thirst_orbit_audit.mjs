// Decomposed audit of thirstSolo sugar-dish orbiting, pure-water hydration,
// pool drinking, dropHalf, life, and controlled initial-state / concentration sweeps.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const gitHead = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()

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
      f.molarity = 0
    }
  }
  if (emptyDishes) {
    cfg.food = []
  }
  if (water !== null) cfg.flies[0].water = water
  if (energy !== null) cfg.flies[0].energy = energy
  return cfg
}

function runCase(label, cfg, ticks, cut = {}) {
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const startWater = a.thermal?.water ?? null
  const startEnergy = a.e ?? null
  let minWater = startWater ?? 999
  let maxWater = startWater ?? -999
  let cropPeak = 0

  const dishes = w.food.map((d, idx) => ({
    idx,
    x: d.x,
    y: d.y,
    r: d.r,
    water: !!d.pure,
    molarityMM: d.pure ? 0 : Math.round((d.molarity ?? 0) * 1000),
    minDist: 999,
    dwellTicks: 0,
    visits: 0,
    leaves: 0,
    revisits: 0,
    inZone: false,
    prevAngle: null,
    orbitAngleRad: 0,
  }))

  const periph = {
    water: { tarsalTicks: 0, lipTicks: 0, extTicks: 0, labOpenTicks: 0, pumpTicks: 0, peakMN9: 0, peakLB3a: 0, peakLB3b: 0, peakGNG089: 0, peakGNG015: 0 },
    sugar: { tarsalTicks: 0, lipTicks: 0, extTicks: 0, labOpenTicks: 0, pumpTicks: 0, peakMN9: 0, peakLB3a: 0, peakLB3b: 0, peakGNG089: 0, peakGNG015: 0 },
  }

  const getCell = (c, name) => c?.readout?.[name] ?? c?.peak?.[name] ?? c?.last?.[name] ?? 0

  for (let t = 0; t < ticks; t++) {
    w.step()
    const bw = a.thermal?.water ?? 0
    if (bw < minWater) minWater = bw
    if (bw > maxWater) maxWater = bw
    const crop = a.digest?.crop ?? 0
    if (crop > cropPeak) cropPeak = crop

    for (const d of dishes) {
      const dx = a.x - d.x
      const dy = a.y - d.y
      const dist = Math.hypot(dx, dy) - d.r
      if (dist < d.minDist) d.minDist = dist
      const inside = dist <= 4 && a.z < 1
      if (inside) {
        d.dwellTicks++
        if (!d.inZone) {
          if (d.visits > 0) d.revisits++
          d.visits++
        }
        const ang = Math.atan2(dy, dx)
        if (d.prevAngle !== null) {
          let da = ang - d.prevAngle
          while (da > Math.PI) da -= 2 * Math.PI
          while (da < -Math.PI) da += 2 * Math.PI
          d.orbitAngleRad += Math.abs(da)
        }
        d.prevAngle = ang
      } else if (d.inZone) {
        d.leaves++
        d.prevAngle = null
      }
      d.inZone = inside
    }

    const s = a.stimulus
    const m = a.brain.mouth
    const c = a.thirstCandidate?.circuit
    const mn9 = a.brain.mn ?? 0
    const ext = (m?.hinge ?? 0) > 0.2 || mn9 > 0.2
    const labOpen = ((m?.labL ?? 0) + (m?.labR ?? 0)) * 0.5 > 0.15
    const pump = (m?.pump ?? 0) > 0.1
    const lb3a = getCell(c, 'LB3a')
    const lb3b = getCell(c, 'LB3b')
    const g089 = getCell(c, 'GNG089')
    const g015 = getCell(c, 'GNG015')

    const wFoot = (s.waterFoot ?? 0) > 0.05
    const wLip = (s.waterLips ?? 0) > 0.05
    if (wFoot) periph.water.tarsalTicks++
    if (wLip) periph.water.lipTicks++
    if (wFoot || wLip) {
      if (ext) periph.water.extTicks++
      if (labOpen) periph.water.labOpenTicks++
      if (pump) periph.water.pumpTicks++
      if (mn9 > periph.water.peakMN9) periph.water.peakMN9 = mn9
      if (lb3a > periph.water.peakLB3a) periph.water.peakLB3a = lb3a
      if (lb3b > periph.water.peakLB3b) periph.water.peakLB3b = lb3b
      if (g089 > periph.water.peakGNG089) periph.water.peakGNG089 = g089
      if (g015 > periph.water.peakGNG015) periph.water.peakGNG015 = g015
    }

    const sFoot = (s.tarsal ?? 0) > 0.05
    const sLip = (s.sweet ?? 0) > 0.05
    if (sFoot) periph.sugar.tarsalTicks++
    if (sLip) periph.sugar.lipTicks++
    if (sFoot || sLip) {
      if (ext) periph.sugar.extTicks++
      if (labOpen) periph.sugar.labOpenTicks++
      if (pump) periph.sugar.pumpTicks++
      if (mn9 > periph.sugar.peakMN9) periph.sugar.peakMN9 = mn9
      if (lb3a > periph.sugar.peakLB3a) periph.sugar.peakLB3a = lb3a
      if (lb3b > periph.sugar.peakLB3b) periph.sugar.peakLB3b = lb3b
      if (g089 > periph.sugar.peakGNG089) periph.sugar.peakGNG089 = g089
      if (g015 > periph.sugar.peakGNG015) periph.sugar.peakGNG015 = g015
    }
  }

  const waterNL = a.stats?.waterNL ?? 0
  const foodNL = a.stats?.foodNL ?? 0
  const endWater = a.thermal?.water ?? null
  const endEnergy = a.e ?? null
  const waterDish = dishes.find((d) => d.water)
  const sugarDishes = dishes.filter((d) => !d.water)
  const sugarDwellS = sugarDishes.reduce((s, d) => s + d.dwellTicks, 0) * 0.01

  let classification = 'neutral'
  if (waterNL > 0.5) classification = 'drankPureWater'
  else if (foodNL > 1 && endWater !== null && startWater !== null && endWater > startWater)
    classification = 'hydratedViaSugar'
  else if (waterDish && waterDish.visits > 0 && waterNL <= 0.5)
    classification = 'passedWaterUndrunk'
  else if (sugarDwellS > 20 && endWater !== null && endWater < 0.6)
    classification = 'trappedNearSugarDehydrated'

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
    deltaWater: startWater !== null && endWater !== null ? r(endWater - startWater, 4) : null,
    startEnergy: r(startEnergy, 4),
    endEnergy: r(endEnergy, 4),
    foodNL: r(foodNL, 3),
    waterNL: r(waterNL, 3),
    cropPeakNL: r(cropPeak, 3),
    classification,
    dishes: dishes.map((d) => ({
      idx: d.idx,
      type: d.water ? 'water' : `sugar_${d.molarityMM}mM`,
      minDistMm: r(d.minDist, 2),
      dwellS: r(d.dwellTicks * 0.01, 2),
      visits: d.visits,
      leaves: d.visits > 0 ? d.leaves : 0,
      revisits: d.revisits,
      orbitAngleRad: r(d.orbitAngleRad, 2),
    })),
    peripheral: {
      water: {
        tarsalS: r(periph.water.tarsalTicks * 0.01, 2),
        lipS: r(periph.water.lipTicks * 0.01, 2),
        extS: r(periph.water.extTicks * 0.01, 2),
        labOpenS: r(periph.water.labOpenTicks * 0.01, 2),
        pumpS: r(periph.water.pumpTicks * 0.01, 2),
        peakMN9: r(periph.water.peakMN9, 3),
      },
      sugar: {
        tarsalS: r(periph.sugar.tarsalTicks * 0.01, 2),
        lipS: r(periph.sugar.lipTicks * 0.01, 2),
        extS: r(periph.sugar.extTicks * 0.01, 2),
        labOpenS: r(periph.sugar.labOpenTicks * 0.01, 2),
        pumpS: r(periph.sugar.pumpTicks * 0.01, 2),
        peakMN9: r(periph.sugar.peakMN9, 3),
      },
    },
  }
}

const cases = [
  ['thirstSolo_4119', makeThirstCfg(4119), 6000, {}],
  ['thirstSolo_319421', makeThirstCfg(319421), 6000, {}],
  ['thirstSolo_4119_mirror', makeThirstCfg(4119, { mirror: true }), 6000, {}],
  ['thirstSolo_319421_mirror', makeThirstCfg(319421, { mirror: true }), 6000, {}],
  ['thirstSolo_holdout_419023', makeThirstCfg(419023), 6000, {}],
  ['thirstSolo_holdout_523007', makeThirstCfg(523007), 6000, {}],
  ['thirstSolo_holdout_631019', makeThirstCfg(631019), 6000, {}],
  ['thirstSolo_holdout_743027', makeThirstCfg(743027), 6000, {}],
  ['pool_default_30s', prepare('pool'), 3000, {}],
  ['pool_priorMouthTouch_30s', prepare('pool'), 3000, { priorMouthTouch: true }],
  ['pool_localConductance_30s', prepare('pool'), 3000, { localConductance: true }],
  ['pool_fullConductance_30s', prepare('pool'), 3000, { fullConductance: true }],
  ['dropHalf_default_30s', prepare('dropHalf'), 3000, {}],
  ['state_4119_hungryOnly', makeThirstCfg(4119, { energy: 0.35, water: 0.95 }), 6000, {}],
  ['state_4119_thirstyOnly', makeThirstCfg(4119, { energy: 0.95, water: 0.55 }), 6000, {}],
  ['state_4119_hungryAndThirsty', makeThirstCfg(4119, { energy: 0.35, water: 0.55 }), 6000, {}],
  ['state_4119_sated', makeThirstCfg(4119, { energy: 0.95, water: 0.95 }), 6000, {}],
  ['conc_4119_0mM_allWater', makeThirstCfg(4119, { waterOnly: true }), 6000, {}],
  ['conc_4119_100mM', makeThirstCfg(4119, { sugarMM: 100 }), 6000, {}],
  ['ctrl_4119_noDishes', makeThirstCfg(4119, { emptyDishes: true }), 6000, {}],
]

const results = []
for (const [label, cfg, ticks, cut] of cases) {
  const row = runCase(label, cfg, ticks, cut)
  results.push(row)
  console.log(`${label}: waterNL=${row.waterNL} foodNL=${row.foodNL} dW=${row.deltaWater} class=${row.classification}`)
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead,
  scope: 'Decomposed audit of thirstSolo (4119, 319421, mirror, 4 fresh seeds), pool diagnostic cuts, dropHalf, state grid, sugar concentration sweep, and empty-dish control.',
  results,
}
const dest = process.argv[2] ?? 'results/audit/phase15ca_thirst_orbit.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(`Saved ${dest} (${results.length} cases)`)
