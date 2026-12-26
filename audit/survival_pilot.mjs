// Real continuous multi-bout autonomous survival pilot running CandidateRoom
// (exact unified MaleCNS circuit) on survival3/layout.mjs scenes:
//   (a) 15-min matched default state (normal, noFood, noWater)
//   (b) 60-min continuous multi-need foraging state (e=0.34, water=0.62)
//       comparing normal vs noFood vs noWater controls.
// Never modifies results/survival3/ or habitat/world.mjs.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { scene } from '../survival3/layout.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'

const args = process.argv.slice(2)
const outIdx = args.includes('--out') ? args.indexOf('--out') : -1
const outPath = outIdx >= 0 ? args[outIdx + 1] : null
const quickOnly = args.includes('--quick')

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

function runTrial({ label, mode, hours, initEnergy = null, initWater = null }) {
  const cfg = scene(1, 1, mode)
  if (initEnergy !== null) cfg.flies[0].energy = initEnergy
  if (initWater !== null) cfg.flies[0].water = initWater
  const w = new CandidateRoom(cfg)
  const a = w.flies[0]
  const targetMs = Math.round(hours * 3600 * 1000)
  const t0 = Date.now()
  let lastPrint = t0
  const startWater = a.thermal.water
  const startEnergy = a.e
  let restTicks = 0
  let totalTicks = 0
  let nanSeen = false
  const samples = []
  while (w.ms < targetMs && a.alive) {
    w.step()
    totalTicks++
    if ((a.stimulus.wake ?? 1) < 0.5) restTicks++
    if (!Number.isFinite(a.x) || !Number.isFinite(a.e) || !Number.isFinite(a.thermal.water)) nanSeen = true
    if (w.ms % (300 * 1000) === 0) {
      samples.push({
        min: w.ms / 60000,
        alive: a.alive,
        water: +a.thermal.water.toFixed(4),
        energy: +a.e.toFixed(4),
        foodNL: +a.stats.foodNL.toFixed(3),
        waterNL: +a.stats.waterNL.toFixed(3),
        sips: a.digest?.sips ?? 0,
        flights: a.thorax?.air?.total ?? a.stats.flights,
      })
    }
    const now = Date.now()
    if (now - lastPrint > 30000) {
      console.log(
        `[survival] ${label}/${mode} sim=${(w.ms / 60000).toFixed(1)}min wall=${((now - t0) / 1000).toFixed(1)}s w=${a.thermal.water.toFixed(3)} e=${a.e.toFixed(3)} fNL=${a.stats.foodNL.toFixed(1)} wNL=${a.stats.waterNL.toFixed(1)} fl=${a.thorax?.air?.total ?? a.stats.flights}`,
      )
      lastPrint = now
    }
  }
  const wallSec = +((Date.now() - t0) / 1000).toFixed(2)
  const row = {
    label,
    mode,
    targetHours: hours,
    elapsedHours: +(w.ms / 3600000).toFixed(4),
    wallSeconds: wallSec,
    est48hHoursWall: +((wallSec / Math.max(0.001, w.ms / 3600000)) * 48 / 3600).toFixed(2),
    alive: a.alive,
    cause: a.cause ?? null,
    nanFree: !nanSeen,
    startWater: +startWater.toFixed(4),
    endWater: +a.thermal.water.toFixed(4),
    startEnergy: +startEnergy.toFixed(4),
    endEnergy: +a.e.toFixed(4),
    foodNL: +a.stats.foodNL.toFixed(3),
    waterNL: +a.stats.waterNL.toFixed(3),
    sips: a.digest?.sips ?? 0,
    flights: a.thorax?.air?.total ?? a.stats.flights,
    restFrac: +(restTicks / Math.max(1, totalTicks)).toFixed(4),
    maxError: w.maxError,
    samples,
  }
  console.log('[survival] DONE:', JSON.stringify(row))
  globalThis.gc?.()
  return row
}

const rows = []
// (a) 15-min matched survival3 default state
for (const mode of ['normal', 'noFood', 'noWater']) {
  rows.push(runTrial({ label: 'matched15m', mode, hours: 0.25 }))
}
// (b) 60-min continuous multi-need foraging state (unless --quick)
if (!quickOnly) {
  for (const mode of ['normal', 'noFood', 'noWater']) {
    rows.push(runTrial({ label: 'foraging60m', mode, hours: 1.0, initEnergy: 0.34, initWater: 0.62 }))
  }
}

const report = {
  gitHead,
  gitDirty,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  note: 'Continuous Habitat + UnifiedLocalCircuit pilot (15m matched default + 60m multi-need foraging/deprivation); does NOT overwrite frozen results/survival3/.',
  allAlive: rows.every((r) => r.alive),
  nanFree: rows.every((r) => r.nanFree),
  rows,
}
if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
