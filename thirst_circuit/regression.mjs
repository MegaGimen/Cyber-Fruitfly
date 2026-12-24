// Same-version multi-behavior regression for the frozen CandidateRoom.
// Part A: all 51 presets startup (12 steps) + conservation check.
// Part B: extended behavioral assays covering drinking, feeding, sated restraint,
//         takeoff/landing, obstacle avoidance, multi-fly competition/courtship, egg-laying.
// Saves results/thirst_circuit/regression.json and supports --check.
import '../unified/native_node.mjs'
import { CandidateRoom } from './candidate.mjs'
import { presets, prepare } from '../integrated/scenes.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const outFile = new URL('../results/thirst_circuit/regression.json', import.meta.url)
const CHECK = process.argv.includes('--check')

function checkFiniteFly(a) {
  assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z))
  assert.ok(Number.isFinite(a.thermal.water) && Number.isFinite(a.e))
}

// --- Part A: All 51 presets startup & conservation ---
const startup = []
for (const [key] of presets) {
  const cfg = prepare(key)
  const w = new CandidateRoom(cfg)
  for (let i = 0; i < 12; i++) {
    w.step()
    for (const a of w.flies) checkFiniteFly(a)
  }
  assert.ok(w.maxError < 1e-5, `startup ${key} maxError=${w.maxError}`)
  startup.push({
    key,
    adults: w.flies.length,
    alive: w.flies.filter((a) => a.alive).length,
    ms: w.ms,
    maxError: w.maxError,
    ok: true,
  })
  globalThis.gc?.()
}
console.log(`Part A startup: ${startup.length}/${presets.length} presets passed (all maxError < 1e-5)`)

// --- Part B: Extended same-version behavioral assays ---
const ASSAYS = [
  { id: 'pool_20s', scene: 'pool', steps: 2000, group: 'drinking' },
  { id: 'dropSip_10s', scene: 'dropSip', steps: 1000, group: 'drinking' },
  { id: 'thirstSolo_4119_60s', scene: 'thirstSolo', steps: 6000, group: 'drinking' },
  { id: 'thirstSolo_10007_60s', scene: 'thirstSolo', steps: 6000, seed: 10007, group: 'drinking' },
  { id: 'hungrySolo_60s', scene: 'hungrySolo', steps: 6000, group: 'feeding' },
  { id: 'fruit_20s', scene: 'fruit', steps: 2000, group: 'feeding' },
  { id: 'dropHalf_10s', scene: 'dropHalf', steps: 1000, group: 'feeding' },
  { id: 'orchardSolo_60s', scene: 'orchardSolo', steps: 6000, group: 'restraint' },
  { id: 'open_25s', scene: 'open', steps: 2500, group: 'flight' },
  { id: 'screen_20s', scene: 'screen', steps: 2000, group: 'obstacle' },
  { id: 'screenMirror_20s', scene: 'screenMirror', steps: 2000, group: 'obstacle' },
  { id: 'screenPair_15s', scene: 'screenPair', steps: 1500, group: 'social' },
  { id: 'court_15s', scene: 'court', steps: 1500, group: 'social' },
  { id: 'rivals_15s', scene: 'rivals', steps: 1500, group: 'social' },
  { id: 'orchard_15s', scene: 'orchard', steps: 1500, group: 'social' },
  { id: 'lay_30s', scene: 'lay', steps: 3000, group: 'egg_laying' },
]

const assays = []
for (const spec of ASSAYS) {
  const cfg = prepare(spec.scene)
  if (spec.seed !== undefined) cfg.seed = spec.seed
  const w = new CandidateRoom(cfg)
  const starts = w.flies.map((a) => ({ water: a.thermal.water, energy: a.e }))
  const peakMN9 = w.flies.map(() => 0)
  const peakSong = w.flies.map(() => 0)
  const peakMate = w.flies.map(() => 0)
  const peakOvi = w.flies.map(() => 0)
  const peakEject = w.flies.map(() => 0)
  const maxZ = w.flies.map(() => 0)
  const firstTakeoff = w.flies.map(() => null)
  const firstLanding = w.flies.map(() => null)
  const secondTakeoff = w.flies.map(() => null)
  const wasAir = w.flies.map((a) => a.z > 1)
  const minBoxClearance = w.boxes.length ? Infinity : null
  let minBox = minBoxClearance
  const initialEggs = (w.eggs?.length ?? 0)

  for (let i = 1; i <= spec.steps; i++) {
    w.step()
    for (let j = 0; j < w.flies.length; j++) {
      const a = w.flies[j]
      if (!a.alive) continue
      checkFiniteFly(a)
      const o = a.thirstCandidate?.oral
      if (o && o.mn9 > peakMN9[j]) peakMN9[j] = o.mn9
      if (a.brain.songMotor > peakSong[j]) peakSong[j] = a.brain.songMotor
      if (a.brain.mate > peakMate[j]) peakMate[j] = a.brain.mate
      if (a.brain.ovi > peakOvi[j]) peakOvi[j] = a.brain.ovi
      if (a.brain.eject > peakEject[j]) peakEject[j] = a.brain.eject
      if (a.z > maxZ[j]) maxZ[j] = a.z
      const air = a.z > 1
      if (air && !wasAir[j]) {
        if (firstTakeoff[j] === null) firstTakeoff[j] = w.ms
        else if (firstLanding[j] !== null && secondTakeoff[j] === null) secondTakeoff[j] = w.ms
      } else if (!air && wasAir[j] && firstTakeoff[j] !== null && firstLanding[j] === null) {
        firstLanding[j] = w.ms
      }
      wasAir[j] = air
      for (const bx of w.boxes) {
        const dx = Math.max(bx.left - a.x, 0, a.x - bx.right)
        const dy = Math.max(bx.bottom - a.y, 0, a.y - bx.top)
        const d = Math.hypot(dx, dy)
        if (d < minBox) minBox = d
      }
    }
  }
  assert.ok(w.maxError < 1e-5, `assay ${spec.id} maxError=${w.maxError}`)
  const flies = w.flies.map((a, j) => ({
    sex: a.sex,
    alive: a.alive,
    foodNL: +a.stats.foodNL.toFixed(3),
    waterNL: +a.stats.waterNL.toFixed(3),
    dWater: +(a.thermal.water - starts[j].water).toFixed(5),
    dEnergy: +(a.e - starts[j].energy).toFixed(5),
    flights: a.stats.flights,
    contacts: +a.stats.contacts.toFixed(3),
    maxZ: +maxZ[j].toFixed(3),
    firstTakeoffMs: firstTakeoff[j],
    firstLandingMs: firstLanding[j],
    secondTakeoffMs: secondTakeoff[j],
    peakMN9: +peakMN9[j].toFixed(4),
    peakSong: +peakSong[j].toFixed(4),
    peakMate: +peakMate[j].toFixed(4),
    peakOvi: +peakOvi[j].toFixed(4),
    peakEject: +peakEject[j].toFixed(4),
  }))
  const row = {
    id: spec.id,
    group: spec.group,
    scene: spec.scene,
    durationS: w.ms / 1000,
    eggsLaid: (w.eggs?.length ?? 0) - initialEggs,
    minBoxClearance: minBox === null ? null : +minBox.toFixed(3),
    maxError: w.maxError,
    flies,
  }
  console.log(spec.id.padEnd(22), JSON.stringify({ eggs: row.eggsLaid, minBox: row.minBoxClearance, f0: { food: flies[0]?.foodNL, water: flies[0]?.waterNL, dW: flies[0]?.dWater, fl: flies[0]?.flights, z: flies[0]?.maxZ, t1: flies[0]?.firstTakeoffMs, l1: flies[0]?.firstLandingMs, t2: flies[0]?.secondTakeoffMs, song: flies[0]?.peakSong, mate: flies[0]?.peakMate, ovi: flies[0]?.peakOvi } }))
  assays.push(row)
  globalThis.gc?.()
}

const payload = { version: 'fec83df+thirst_circuit', startupCount: startup.length, startup, assays }
if (CHECK) {
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), JSON.parse(readFileSync(outFile, 'utf8')))
  console.log('CHECK OK: regression.json')
} else {
  mkdirSync(dirname(outFile.pathname), { recursive: true })
  writeFileSync(outFile, JSON.stringify(payload, null, 2) + '\n')
  console.log('WROTE: regression.json')
}
