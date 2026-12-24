// Criterion E: Same-version behavioral regression comparing IntegratedRoom (fec83df)
// vs CandidateRoom using accurate ground-truth fields:
//   - flight: a.thorax.air (airborne, total, air*0.01) instead of a.z > 1
//   - egg-laying: w.deposited, w.brood.length, and reproductive ledger instead of w.eggs
import '../unified/native_node.mjs'
import { IntegratedRoom } from '../integrated/room.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const SPECS = [
  { scene: 'dropSip', steps: 1000 },
  { scene: 'dropHalf', steps: 1000 },
  { scene: 'pool', steps: 1000 },
  { scene: 'hungrySolo', steps: 2000 },
  { scene: 'orchardSolo', steps: 2000 },
  { scene: 'open', steps: 2500 },
  { scene: 'screen', steps: 2000 },
  { scene: 'court', steps: 1500 },
  { scene: 'rivals', steps: 1500 },
  { scene: 'lay', steps: 3000 },
]

function runOne(Room, spec) {
  const w = new Room(prepare(spec.scene))
  const starts = w.flies.map((a) => ({ water: a.thermal.water, energy: a.e }))
  const peakMN9 = w.flies.map(() => 0)
  const peakSong = w.flies.map(() => 0)
  const peakMate = w.flies.map(() => 0)
  const maxZ = w.flies.map(() => 0)
  const lipHits = w.flies.map(() => 0)
  const firstTakeoffMs = w.flies.map(() => null)
  const firstLandingMs = w.flies.map(() => null)
  const secondTakeoffMs = w.flies.map(() => null)
  const wasAir = w.flies.map((a) => Boolean(a.thorax?.air?.airborne))
  const thoraxAirTracked = w.flies.every((a) => a.thorax?.air !== undefined)
  let firstEggMs = null
  let minBoxClearance = w.boxes.length ? Infinity : null

  for (let i = 0; i < spec.steps; i++) {
    w.step()
    if ((w.deposited ?? 0) > 0) firstEggMs ??= w.ms
    for (let j = 0; j < w.flies.length; j++) {
      const a = w.flies[j]
      if (!a.alive) continue
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z))
      assert.ok(Number.isFinite(a.thermal.water) && Number.isFinite(a.e))
      if (a.brain.mn > peakMN9[j]) peakMN9[j] = a.brain.mn
      if (a.brain.songMotor > peakSong[j]) peakSong[j] = a.brain.songMotor
      if (a.brain.mate > peakMate[j]) peakMate[j] = a.brain.mate
      if (a.z > maxZ[j]) maxZ[j] = a.z
      if (a.jaw?.last?.hit.some((k) => k >= 0)) lipHits[j]++

      if (a.thorax?.air) {
        const air = Boolean(a.thorax.air.airborne)
        if (air && !wasAir[j]) {
          if (firstTakeoffMs[j] === null) firstTakeoffMs[j] = w.ms
          else if (firstLandingMs[j] !== null && secondTakeoffMs[j] === null) secondTakeoffMs[j] = w.ms
        } else if (!air && wasAir[j] && firstTakeoffMs[j] !== null && firstLandingMs[j] === null) {
          firstLandingMs[j] = w.ms
        }
        wasAir[j] = air
      }

      for (const bx of w.boxes) {
        const dx = Math.max(bx.left - a.x, 0, a.x - bx.right)
        const dy = Math.max(bx.bottom - a.y, 0, a.y - bx.top)
        const d = Math.hypot(dx, dy)
        if (d < minBoxClearance) minBoxClearance = d
      }
    }
  }

  assert.ok(w.maxError < 1e-5, `regression ${spec.scene} maxError=${w.maxError}`)
  const f0 = w.flies[0]
  const reproLedger = w.flies.map((a) => ({
    sex: a.sex,
    eggsCarried: a.repro?.eggs ?? a.eggs ?? null,
    mated: a.repro?.mated ?? null,
    laid: a.stats?.laid ?? null,
  }))
  const res = {
    scene: spec.scene,
    durationS: w.ms / 1000,
    maxError: w.maxError,
    alive: f0.alive,
    foodNL: +f0.stats.foodNL.toFixed(6),
    waterNL: +f0.stats.waterNL.toFixed(6),
    dWater: +(f0.thermal.water - starts[0].water).toFixed(6),
    dEnergy: +(f0.e - starts[0].energy).toFixed(6),
    lipHits: lipHits[0],
    peakMN9: +peakMN9[0].toFixed(5),
    peakSong: +Math.max(...peakSong).toFixed(5),
    peakMate: +Math.max(...peakMate).toFixed(5),
    contacts: +Math.max(...w.flies.map((a) => a.stats.contacts)).toFixed(4),
    thoraxAirTracked,
    flights: f0.thorax?.air?.total ?? f0.stats.flights,
    airSeconds: f0.thorax?.air ? +(f0.thorax.air.air * 0.01).toFixed(3) : null,
    firstTakeoffMs: firstTakeoffMs[0],
    firstLandingMs: firstLandingMs[0],
    secondTakeoffMs: secondTakeoffMs[0],
    maxZ: +maxZ[0].toFixed(3),
    minBoxClearance: minBoxClearance === null ? null : +minBoxClearance.toFixed(3),
    deposited: w.deposited ?? 0,
    broodCount: w.brood?.length ?? 0,
    firstEggMs,
    reproLedger,
  }
  globalThis.gc?.()
  return res
}

export function runRegression({ quiet = false } = {}) {
  const oldRes = {}
  const newRes = {}
  for (const spec of SPECS) {
    oldRes[spec.scene] = runOne(IntegratedRoom, spec)
    newRes[spec.scene] = runOne(CandidateRoom, spec)
    if (!quiet) {
      const o = oldRes[spec.scene]
      const n = newRes[spec.scene]
      console.log(
        `[regression] ${spec.scene.padEnd(11)} old(w=${o.waterNL.toFixed(2)},f=${o.foodNL.toFixed(2)},dep=${o.deposited},fl=${o.flights}) new(w=${n.waterNL.toFixed(2)},f=${n.foodNL.toFixed(2)},dep=${n.deposited},fl=${n.flights})`,
      )
    }
  }

  const allConservationOk = SPECS.every(
    (s) => oldRes[s.scene].maxError < 1e-5 && newRes[s.scene].maxError < 1e-5,
  )
  const checks = {
    dropSipNonRegression: oldRes.dropSip.waterNL > 0 ? newRes.dropSip.waterNL > 0 : true,
    layAccurateAndPreserved: newRes.lay.deposited >= 1 && oldRes.lay.deposited >= 1,
    flightAirTracked:
      newRes.open.thoraxAirTracked === true && (oldRes.open.flights >= 1 ? newRes.open.flights >= 1 : true),
    hungryFeeds: newRes.hungrySolo.foodNL > 0,
    allConservationOk,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) console.log('[regression] checks:', JSON.stringify(checks))
  return { old: oldRes, new: newRes, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runRegression()
  if (!out.allPassed) process.exitCode = 1
}
