// Observable baseline & turn-budget recorder for the published fec83df model.
// Never alters neural states or meals except in the explicit short-window
// diagnostic arm `thirstSolo_oralBiT0` (which asserts zero water taste input).
import { IntegratedRoom } from '../integrated/room.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const CONDITIONS = [
  { id: 'thirstSolo', scene: 'thirstSolo', steps: 6000 },
  { id: 'thirstSolo_oralBiT0', scene: 'thirstSolo', steps: 1000, oralBiT0: true },
  { id: 'orchardSolo', scene: 'orchardSolo', steps: 6000 },
  { id: 'hungrySolo', scene: 'hungrySolo', steps: 6000 },
  { id: 'thirstSolo_swapA', scene: 'thirstSolo', steps: 6000, swapA: true },
  { id: 'pool', scene: 'pool', steps: 2000 },
  { id: 'dropHalf', scene: 'dropHalf', steps: 1000 },
]

const outFile = new URL('../results/thirst_circuit/baseline.json', import.meta.url)

function statsAccum() {
  return { n: 0, sum: 0, sumAbs: 0, sumSq: 0, max: -Infinity, min: Infinity }
}
function push(acc, v) {
  const x = Number.isFinite(v) ? v : 0
  acc.n++
  acc.sum += x
  acc.sumAbs += Math.abs(x)
  acc.sumSq += x * x
  if (x > acc.max) acc.max = x
  if (x < acc.min) acc.min = x
}
function fin(acc) {
  if (!acc.n) return { n: 0, mean: 0, meanAbs: 0, rms: 0, min: 0, max: 0 }
  return {
    n: acc.n,
    mean: acc.sum / acc.n,
    meanAbs: acc.sumAbs / acc.n,
    rms: Math.sqrt(acc.sumSq / acc.n),
    min: acc.min,
    max: acc.max,
  }
}

function runOne(spec) {
  const cfg = prepare(spec.scene)
  const w = new IntegratedRoom(cfg)
  if (spec.swapA) {
    const q = w.food[0],
      water = w.food[2]
    ;[q.x, water.x] = [water.x, q.x]
    ;[q.y, water.y] = [water.y, q.y]
  }
  const a = w.flies[0]
  const b = a.brain
  const env = b.environment
  const h = a.thermal
  const f = h.fluid

  if (spec.oralBiT0) {
    const oral = b.oral.bind(b)
    b.oral = (s, stretch, cut) => {
      if (s.waterFoot || s.waterLips.some(Boolean)) throw Error('unexpected water taste in oralBiT0')
      return oral({ ...s, biT: 0 }, stretch, cut)
    }
  }

  const ledger = new IntakeLedger(w)
  const startWater = h.water
  const startEnergy = a.e

  const sites = w.food.map((v) => ({
    x: v.x,
    y: v.y,
    pure: v.pure,
    r: v.r,
    sucroseMM: v.sucroseMM ?? 0,
    nearMs: 0,
    turns: 0,
    lips: 0,
    closest: Infinity,
  }))

  // Track the dish index corresponding to the left juice dish (-22, -10) when present.
  const leftJuiceIdx = sites.findIndex((p) => !p.pure && Math.hypot(p.x + 22, p.y + 10) < 1)

  const peaks = {
    tarsalSugar: 0,
    palateLegSugar: 0,
    waterFoot: 0,
    sweetLip: 0,
    waterLip: 0,
    thirst: 0,
    isn: 0,
    biT: 0,
    insulin: 0,
    akh: 0,
    hunger: 0,
    gustatory: 0,
    initialTaste: 0,
    spikeDrive: 0,
    rawMN9: 0,
    sugarGain: 0,
    waterAccept: 0,
    waterDriveEst: 0,
    sugarDriveEst: 0,
    mn: 0,
    hinge: 0,
    proboscis: 0,
    pump: 0,
    janu: 0,
    moist: 0,
    dry: 0,
    humContrast: 0,
    mTurn: 0,
    mSugarTurn: 0,
    mExplore: 0,
    mAvoid: 0,
  }
  const spikeTotals = {}
  const spikePeak = {}

  const turnBudgetNearLeft = {
    mTurn: statsAccum(),
    sugarTurnWeighted: statsAccum(),
    mExplore: statsAccum(),
    mAvoid: statsAccum(),
    odorGuideProxy: statsAccum(),
    humContrast: statsAccum(),
    humDiff: statsAccum(),
    directionNet: statsAccum(),
  }

  let positiveTarsalSteps = 0
  let positiveWaterFootSteps = 0
  let positiveLipHits = 0
  let minLipHeight = Infinity
  let minLipHeightNearLeft = Infinity
  let headingReversals = 0
  let lastTurnSign = 0
  let first = {}
  const note = (k, cond) => {
    if (cond) first[k] ??= w.ms
  }

  let lastOralBiT = 0
  const samples = []
  let prevTurn = a.turn

  for (let i = 1; i <= spec.steps; i++) {
    const px = a.x,
      py = a.y
    w.step()
    ledger.tick(w)
    assert.ok(a.alive && Number.isFinite(h.water))

    const s = a.stimulus
    const tarsalMax = Math.max(...s.tarsal)
    const palateLegMax = Math.max(...a.palate.legs)
    const waterLipMax = Math.max(...s.waterLips)
    const lipHitAny = Boolean(a.jaw.last?.hit.some((j) => j >= 0))
    const lipLow = a.jaw.last?.low ?? Infinity
    if (lipLow < minLipHeight) minLipHeight = lipLow

    if (tarsalMax > 0 || palateLegMax > 0) positiveTarsalSteps++
    if (s.waterFoot > 0) positiveWaterFootSteps++
    if (lipHitAny) positiveLipHits++

    note('footSugar', tarsalMax > 0 || palateLegMax > 0)
    note('footWater', s.waterFoot > 0)
    note('lipSugar', s.sweet > 0)
    note('lipWater', waterLipMax > 0)
    note('food', a.stats.foodNL > 0)
    note('water', a.stats.waterNL > 0)

    let nearLeft = false
    for (const [j, p] of sites.entries()) {
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      if (d < p.closest) p.closest = d
      if (d <= p.r + 3 && a.z < 1) {
        p.nearMs += 10
        const delta = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(py - p.y, px - p.x)
        p.turns += Math.atan2(Math.sin(delta), Math.cos(delta)) / (2 * Math.PI)
        if (j === leftJuiceIdx) {
          nearLeft = true
          if (lipLow < minLipHeightNearLeft) minLipHeightNearLeft = lipLow
        }
      }
      if (a.jaw.last?.hit.includes(j)) {
        p.lips++
        note('lip' + j, true)
      }
    }

    const effBiT = spec.oralBiT0 ? 0 : s.biT
    const sugarGain = s.waterLips ? 1 - effBiT ** 2 : 1
    const dAcc = s.thirst * effBiT
    const waterAccept = (dAcc * dAcc) / (dAcc * dAcc + 0.24 ** 2)
    const stretch = s.native && !w.cut.Piezo ? 1 / (1 + Math.exp(-((s.waterLips ? (s.crop * 150) / 374 : s.crop) - 0.36) * 18)) : 0
    const sugarGate = 1 / (1 + Math.exp(-(b.hunger + 0.48 * b.mn - 0.64 * stretch - 0.8 * b.ovi - 0.9 * b.alarm - 0.25 * b.ast - 0.32) * 12))
    const sugarDriveEst = sugarGain * b.rawMN9 * sugarGate
    const waterDriveEst = waterLipMax * waterAccept * (1 - stretch) * (1 - b.alarm)

    // Real spike counts from the 549-cell MaleCNS local graph.
    const counts = a.palate.primary.counts
    for (const [k, v] of Object.entries(counts)) {
      spikeTotals[k] = (spikeTotals[k] ?? 0) + v
      spikePeak[k] = Math.max(spikePeak[k] ?? 0, v)
    }

    const obs = {
      tarsalSugar: tarsalMax,
      palateLegSugar: palateLegMax,
      waterFoot: s.waterFoot,
      sweetLip: s.sweet,
      waterLip: waterLipMax,
      thirst: s.thirst,
      isn: a.endocrine.isn[0],
      biT: s.biT,
      insulin: a.h.insulin,
      akh: a.h.akh,
      hunger: b.hunger,
      gustatory: b.gustatory,
      initialTaste: a.integration.initialTaste,
      spikeDrive: a.integration.spikeDrive,
      rawMN9: b.rawMN9,
      sugarGain,
      waterAccept,
      waterDriveEst,
      sugarDriveEst,
      mn: b.mn,
      hinge: b.mouth.hinge,
      proboscis: a.proboscis,
      pump: b.mouth.pump,
      janu: env.janu,
      moist: env.moist,
      dry: env.dry,
      humContrast: env.moisture?.contrast ?? 0,
      mTurn: env.turn,
      mSugarTurn: env.sugarTurn,
      mExplore: env.explore,
      mAvoid: env.avoid,
    }
    for (const [k, v] of Object.entries(obs)) {
      if (Math.abs(v) > Math.abs(peaks[k])) peaks[k] = Math.abs(v)
    }

    const turnSign = Math.abs(a.turn) > 0.3 ? Math.sign(a.turn) : 0
    if (turnSign && lastTurnSign && turnSign !== lastTurnSign) headingReversals++
    if (turnSign) lastTurnSign = turnSign
    prevTurn = a.turn

    if (nearLeft) {
      const wall = s.wallR - s.wallL
      const avoid = Math.tanh(4 * wall + 1.3 * b.wander * s.front + 2 * env.bias) * Math.max(s.wallL, s.wallR, s.front)
      const odorProxy = b.food * Math.tanh(2120 * b.olf)
      push(turnBudgetNearLeft.mTurn, env.turn)
      push(turnBudgetNearLeft.sugarTurnWeighted, 1.45 * env.sugarTurn)
      push(turnBudgetNearLeft.mExplore, env.explore)
      push(turnBudgetNearLeft.mAvoid, 1.55 * avoid)
      push(turnBudgetNearLeft.odorGuideProxy, odorProxy)
      push(turnBudgetNearLeft.humContrast, env.moisture?.contrast ?? 0)
      push(turnBudgetNearLeft.humDiff, s.humidity[0] - s.humidity[1])
      push(turnBudgetNearLeft.directionNet, b.turnL - b.turnR)
    }

    if (i % 100 === 0) {
      samples.push({
        s: i / 100,
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        turn: a.turn,
        humL: s.humidity[0],
        humR: s.humidity[1],
        ir40L: env.rate[4],
        ir40R: env.rate[5],
        ir68L: env.rate[6],
        ir68R: env.rate[7],
        ir8L: env.ir8a[0],
        ir8R: env.ir8a[1],
        janu: env.janu,
        mTurn: env.turn,
        mSugarTurn: env.sugarTurn,
        mExplore: env.explore,
        tarsal: tarsalMax,
        waterFoot: s.waterFoot,
        thirst: s.thirst,
        isn: a.endocrine.isn[0],
        biT: s.biT,
        hunger: b.hunger,
        mn: b.mn,
        pump: b.mouth.pump,
        foodNL: a.stats.foodNL,
        waterNL: a.stats.waterNL,
        bodyWater: h.water,
        energy: a.e,
      })
    }
    lastOralBiT = effBiT
  }

  const endWater = h.water
  const waterBalanceErr = Math.abs(
    (endWater - startWater) * h.waterCapacity * 1000 - (f.absorbed - f.evaporated - f.overflow),
  )
  assert.ok(w.maxError < 1e-5, `${spec.id} maxError=${w.maxError}`)
  assert.ok(waterBalanceErr < 1e-5, `${spec.id} waterBalanceErr=${waterBalanceErr}`)

  const res = {
    id: spec.id,
    scene: spec.scene,
    steps: spec.steps,
    durationS: spec.steps / 100,
    oralBiT0: Boolean(spec.oralBiT0),
    swapA: Boolean(spec.swapA),
    startWater,
    endWater,
    startEnergy,
    endEnergy: a.e,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    foodWaterNL: f.swallowed - f.pure,
    absorbedNL: f.absorbed,
    evaporatedNL: f.evaporated,
    positiveTarsalSteps,
    positiveWaterFootSteps,
    positiveLipHits,
    minLipHeight: Number.isFinite(minLipHeight) ? minLipHeight : null,
    minLipHeightNearLeft: Number.isFinite(minLipHeightNearLeft) ? minLipHeightNearLeft : null,
    headingReversals,
    first,
    sites: sites.map((p) => ({ ...p, closest: Number.isFinite(p.closest) ? p.closest : null })),
    peaks,
    spikes: { total: spikeTotals, peakPer10ms: spikePeak },
    turnBudgetNearLeft: Object.fromEntries(Object.entries(turnBudgetNearLeft).map(([k, v]) => [k, fin(v)])),
    maxError: w.maxError,
    waterBalanceErr,
    samples,
  }
  console.log(
    spec.id,
    JSON.stringify({
      foodNL: +res.foodNL.toFixed(3),
      waterNL: +res.waterNL.toFixed(3),
      endWater: +res.endWater.toFixed(5),
      tarsalSteps: res.positiveTarsalSteps,
      lipHits: res.positiveLipHits,
      first: res.first,
      nearMs: res.sites.map((p) => p.nearMs),
      peakMN: +res.peaks.mn.toExponential(3),
      peakRaw: +res.peaks.rawMN9.toFixed(3),
      peakHunger: +res.peaks.hunger.toFixed(3),
      peakBiT: +res.peaks.biT.toFixed(3),
      peakSweet: +res.peaks.gustatory.toFixed(3),
    }),
  )
  return res
}

const rows = []
for (const spec of CONDITIONS) {
  rows.push(runOne(spec))
  globalThis.gc?.()
}

// Verify fec83df anchor numbers
const dflt = rows.find((r) => r.id === 'thirstSolo')
assert.deepEqual(dflt.sites.map((p) => p.nearMs), [0, 51440, 0])
assert.equal(dflt.first.footSugar, 3520)
assert.equal(dflt.positiveTarsalSteps, 3378)
assert.equal(dflt.positiveLipHits, 0)
assert.equal(dflt.foodNL, 0)
assert.equal(dflt.waterNL, 0)

const biT0 = rows.find((r) => r.id === 'thirstSolo_oralBiT0')
assert.ok(biT0.peaks.mn > 0.004 && biT0.peaks.mn < 0.0055, `unexpected biT0 peak mn: ${biT0.peaks.mn}`)
assert.equal(biT0.positiveLipHits, 0)

const payload = { version: 'fec83df', rows }
if (process.argv.includes('--check')) {
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), JSON.parse(readFileSync(outFile, 'utf8')))
  console.log('baseline --check OK')
} else {
  mkdirSync(dirname(outFile.pathname), { recursive: true })
  writeFileSync(outFile, JSON.stringify(payload, null, 2) + '\n')
  console.log('wrote', outFile.pathname)
}
