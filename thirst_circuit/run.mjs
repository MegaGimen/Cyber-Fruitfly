// Verification suite for the isolated Phase-1 CandidateRoom:
//   core + diagnostic controls, bypass-leakage test, cut/reconnect identity,
//   10 fresh held-out seeds, alternative layouts, sucrose sweep, hunger x thirst grid.
// Saves results under results/thirst_circuit/*.json and supports --check.
import { CandidateRoom } from './candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const outDir = new URL('../results/thirst_circuit/', import.meta.url)
const CHECK = process.argv.includes('--check')

const HOLDOUT_SEEDS = [10007, 15227, 21491, 28603, 35801, 42923, 50119, 61333, 72551, 88747]
const CUT_NAMES = [
  'hygro', 'ppk28', 'taste', 'tarsus', 'labellar',
  'ISN', 'BiT', 'Clavicle', 'Fdg', 'Roundup', 'Usnea', 'hygroRelay', 'DNa02',
]

function saveJSON(name, obj) {
  const f = new URL(name, outDir)
  if (CHECK) {
    assert.deepEqual(JSON.parse(JSON.stringify(obj)), JSON.parse(readFileSync(f, 'utf8')), name)
    console.log('CHECK OK:', name)
  } else {
    mkdirSync(dirname(f.pathname), { recursive: true })
    writeFileSync(f, JSON.stringify(obj, null, 2) + '\n')
    console.log('WROTE:', name)
  }
}

function runTrial({
  id,
  scene,
  steps = 6000,
  seed = null,
  water = null,
  energy = null,
  cut = {},
  scrambleLegacy = false,
  swapA = false,
  noOdor = false,
  noSugar = false,
  noLiquid = false,
  mirror = false,
  distantWater = false,
  sucroseMM = null,
}) {
  const cfg = prepare(scene)
  if (seed !== null) cfg.seed = seed
  if (water !== null) cfg.flies[0].water = water
  if (energy !== null) cfg.flies[0].energy = energy
  if (cut && Object.keys(cut).length) cfg.cut = { ...(cfg.cut ?? {}), ...cut }
  if (mirror) {
    cfg.flies = cfg.flies.map((f) => ({ ...f, y: -f.y, yaw: -f.yaw }))
    cfg.food = cfg.food.map((d) => ({ ...d, y: -d.y }))
  }
  if (distantWater && cfg.food.length >= 3) {
    cfg.food[2].x = 28
    cfg.food[2].y = -18
  }
  if (sucroseMM !== null) {
    for (const d of cfg.food) {
      if (!d.water) {
        d.molarity = sucroseMM / 1000
        d.sweetness = sucroseMM > 0 ? 1 : 0
      }
    }
  }
  if (noSugar) {
    for (const d of cfg.food) {
      if (!d.water) {
        d.molarity = 0
        d.sweetness = 0
        d.nutrition = 0
      }
    }
  }

  const w = new CandidateRoom(cfg, { scrambleLegacy, cut })
  if (swapA && w.food.length >= 3) {
    const q = w.food[0],
      waterDish = w.food[2]
    ;[q.x, waterDish.x] = [waterDish.x, q.x]
    ;[q.y, waterDish.y] = [waterDish.y, q.y]
  }
  if (noOdor) for (const d of w.food) if (!d.pure) d.emit = false
  if (noLiquid) {
    for (const d of w.food) {
      d.dry = true
      d.aqueous = 0
      d.waterActivity = 0
      d.sweetness = 0
      d.removed = (d.removed ?? 0) + d.amount
      d.amount = 0
    }
  }

  const a = w.flies[0]
  const h = a.thermal
  const f = h.fluid
  const tc = a.thirstCandidate
  const ledger = new IntakeLedger(w)
  const startWater = h.water
  const startEnergy = a.e

  const sites = w.food.map((v) => ({
    x: v.x,
    y: v.y,
    pure: v.pure,
    r: v.r,
    sucroseMM: v.sucroseMM ?? 0,
    aqueous: v.aqueous,
    nearMs: 0,
    turns: 0,
    lips: 0,
    closest: Infinity,
  }))

  let lipHits = 0
  let footSugarSteps = 0
  let footWaterSteps = 0
  let peakMN9 = 0
  let peakHygroTurn = 0
  let peakISN = 0
  let peakBiT = 0
  let peakClavicle = 0
  let peakUsnea = 0
  let peakFdg = 0
  let peakRoundup = 0
  let peakDNa02Diff = 0
  let first = {}
  const note = (k, cond) => {
    if (cond) first[k] ??= w.ms
  }

  for (let i = 1; i <= steps; i++) {
    const px = a.x,
      py = a.y
    w.step()
    ledger.tick(w)
    if (!a.alive) break
    assert.ok(Number.isFinite(h.water) && Number.isFinite(a.x) && Number.isFinite(a.y))

    const s = a.stimulus
    if (Math.max(...s.tarsal) > 0) {
      footSugarSteps++
      note('footSugar', true)
    }
    if (s.waterFoot > 0) {
      footWaterSteps++
      note('footWater', true)
    }
    if (a.jaw.last?.hit.some((j) => j >= 0)) {
      lipHits++
      note('lipAny', true)
    }
    note('food', a.stats.foodNL > 0)
    note('water', a.stats.waterNL > 0)

    for (const [j, p] of sites.entries()) {
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      if (d < p.closest) p.closest = d
      if (d <= p.r + 3 && a.z < 1) {
        p.nearMs += 10
        const delta = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(py - p.y, px - p.x)
        p.turns += Math.atan2(Math.sin(delta), Math.cos(delta)) / (2 * Math.PI)
      }
      if (a.jaw.last?.hit.includes(j)) {
        p.lips++
        note('lip' + j, true)
      }
    }

    peakMN9 = Math.max(peakMN9, tc.oral.mn9)
    peakHygroTurn = Math.max(peakHygroTurn, Math.abs(tc.hygro.turn))
    peakISN = Math.max(peakISN, tc.oral.isnActivity)
    peakBiT = Math.max(peakBiT, tc.oral.bitActivity)
    peakClavicle = Math.max(peakClavicle, tc.oral.clavicleActivity)
    peakUsnea = Math.max(peakUsnea, tc.oral.usneaActivity)
    peakFdg = Math.max(peakFdg, tc.oral.fdgActivity)
    peakRoundup = Math.max(peakRoundup, tc.oral.roundupActivity)
    peakDNa02Diff = Math.max(peakDNa02Diff, Math.abs(tc.hygro.dna02[1] - tc.hygro.dna02[0]))
  }

  const endWater = h.water
  const waterBalanceErr = Math.abs(
    (endWater - startWater) * h.waterCapacity * 1000 - (f.absorbed - f.evaporated - f.overflow),
  )
  assert.ok(w.maxError < 1e-5, `${id} maxError=${w.maxError}`)
  assert.ok(waterBalanceErr < 1e-5, `${id} waterBalanceErr=${waterBalanceErr}`)

  const res = {
    id,
    scene,
    durationS: w.ms / 1000,
    alive: a.alive,
    startWater,
    endWater,
    startEnergy,
    endEnergy: a.e,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    foodWaterNL: f.swallowed - f.pure,
    absorbedNL: f.absorbed,
    evaporatedNL: f.evaporated,
    endX: a.x,
    endY: a.y,
    endYaw: a.yaw,
    lipHits,
    footSugarSteps,
    footWaterSteps,
    first,
    sites: sites.map((p) => ({
      pure: p.pure,
      sucroseMM: p.sucroseMM,
      aqueous: +p.aqueous.toFixed(5),
      nearMs: p.nearMs,
      turns: +p.turns.toFixed(4),
      lips: p.lips,
      closest: +p.closest.toFixed(3),
    })),
    peaks: {
      mn9: +peakMN9.toFixed(5),
      hygroTurn: +peakHygroTurn.toFixed(5),
      dna02Diff: +peakDNa02Diff.toFixed(5),
      isn: +peakISN.toFixed(5),
      bit: +peakBiT.toFixed(5),
      clavicle: +peakClavicle.toFixed(5),
      usnea: +peakUsnea.toFixed(5),
      fdg: +peakFdg.toFixed(5),
      roundup: +peakRoundup.toFixed(5),
    },
    maxError: w.maxError,
    waterBalanceErr,
  }
  console.log(
    id.padEnd(24),
    JSON.stringify({
      food: +res.foodNL.toFixed(2),
      water: +res.waterNL.toFixed(2),
      dW: +(res.endWater - res.startWater).toFixed(4),
      near: res.sites.map((p) => p.nearMs),
      lips: res.lipHits,
      mn9: +res.peaks.mn9.toFixed(3),
      hTurn: +res.peaks.hygroTurn.toFixed(3),
      first: res.first,
    }),
  )
  globalThis.gc?.()
  return res
}

const mode = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'all'

if (mode === 'all' || mode === 'core') {
  const core = [
    runTrial({ id: 'thirstSolo', scene: 'thirstSolo', steps: 6000 }),
    runTrial({ id: 'orchardSolo', scene: 'orchardSolo', steps: 6000 }),
    runTrial({ id: 'hungrySolo', scene: 'hungrySolo', steps: 6000 }),
    runTrial({ id: 'pool', scene: 'pool', steps: 2000 }),
    runTrial({ id: 'dropHalf', scene: 'dropHalf', steps: 1000 }),
    runTrial({ id: 'thirstSolo_swapA', scene: 'thirstSolo', steps: 6000, swapA: true }),
    runTrial({ id: 'thirstSolo_noOdor', scene: 'thirstSolo', steps: 6000, noOdor: true }),
    runTrial({ id: 'thirstSolo_noSugar', scene: 'thirstSolo', steps: 6000, noSugar: true }),
    runTrial({ id: 'thirstSolo_noLiquid', scene: 'thirstSolo', steps: 6000, noLiquid: true }),
  ]

  // Strict bypass-leakage test: scramble retired legacy variables and require bit-identical output.
  const scrambled = runTrial({ id: 'thirstSolo_scrambled', scene: 'thirstSolo', steps: 6000, scrambleLegacy: true })
  const intact = core[0]
  assert.equal(scrambled.endX, intact.endX, 'bypass leak in endX')
  assert.equal(scrambled.endY, intact.endY, 'bypass leak in endY')
  assert.equal(scrambled.endYaw, intact.endYaw, 'bypass leak in endYaw')
  assert.equal(scrambled.foodNL, intact.foodNL, 'bypass leak in foodNL')
  assert.equal(scrambled.waterNL, intact.waterNL, 'bypass leak in waterNL')
  assert.equal(scrambled.endWater, intact.endWater, 'bypass leak in endWater')
  assert.deepEqual(scrambled.peaks, intact.peaks, 'bypass leak in peaks')
  console.log('BYPASS-LEAKAGE TEST PASSED (bit-identical)')

  saveJSON('candidate_core.json', { bypassLeakagePassed: true, rows: [...core, scrambled] })
}

if (mode === 'all' || mode === 'cuts') {
  const intact = runTrial({ id: 'intact_thirstSolo', scene: 'thirstSolo', steps: 3000 })
  const cuts = CUT_NAMES.map((name) =>
    runTrial({ id: `cut_${name}`, scene: 'thirstSolo', steps: 3000, cut: { [name]: true } }),
  )
  const poolCuts = [
    runTrial({ id: 'pool_intact', scene: 'pool', steps: 1000 }),
    ...['ppk28', 'Clavicle', 'Usnea', 'Roundup'].map((name) =>
      runTrial({ id: `pool_cut_${name}`, scene: 'pool', steps: 1000, cut: { [name]: true } }),
    ),
  ]
  const reconnect = runTrial({ id: 'reconnect_thirstSolo', scene: 'thirstSolo', steps: 3000 })
  assert.equal(reconnect.endX, intact.endX, 'reconnect endX mismatch')
  assert.equal(reconnect.endY, intact.endY, 'reconnect endY mismatch')
  assert.equal(reconnect.foodNL, intact.foodNL, 'reconnect foodNL mismatch')
  assert.equal(reconnect.waterNL, intact.waterNL, 'reconnect waterNL mismatch')
  assert.deepEqual(reconnect.peaks, intact.peaks, 'reconnect peaks mismatch')
  console.log('RECONNECT TEST PASSED (bit-identical)')

  saveJSON('candidate_cuts.json', { reconnectPassed: true, intact, cuts, poolCuts, reconnect })
}

if (mode === 'all' || mode === 'holdout') {
  const seeds = HOLDOUT_SEEDS.map((s) =>
    runTrial({ id: `holdout_seed_${s}`, scene: 'thirstSolo', steps: 6000, seed: s }),
  )
  const layouts = [
    runTrial({ id: 'layout_mirror', scene: 'thirstSolo', steps: 6000, mirror: true }),
    runTrial({ id: 'layout_distantWater', scene: 'thirstSolo', steps: 6000, distantWater: true }),
  ]
  const sucrose = [0, 50, 100, 300, 700, 1000].map((mM) =>
    runTrial({ id: `sucrose_${mM}mM`, scene: 'thirstSolo', steps: 3000, sucroseMM: mM }),
  )
  const grid = []
  for (const wt of [0.59, 0.75, 0.94]) {
    for (const en of [0.25, 0.58, 0.89]) {
      grid.push(runTrial({ id: `grid_w${Math.round(wt * 100)}_e${Math.round(en * 100)}`, scene: 'thirstSolo', steps: 3000, water: wt, energy: en }))
    }
  }
  saveJSON('candidate_holdout.json', { seeds, layouts, sucrose, grid })
}
