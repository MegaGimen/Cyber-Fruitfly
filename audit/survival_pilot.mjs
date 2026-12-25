// Real continuous multi-bout survival pilot running CandidateRoom (exact unified
// 551-node MaleCNS circuit) on survival3/layout.mjs scenes (normal + noFood control).
// Never modifies results/survival3/ or habitat/world.mjs.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { scene } from '../survival3/layout.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'

const args = process.argv.slice(2)
const hoursArg = args.includes('--hours') ? Number(args[args.indexOf('--hours') + 1]) : 1
const outIdx = args.indexOf('--out')
const outPath = outIdx >= 0 ? args[outIdx + 1] : null
const modesArg = args.includes('--modes') ? args[args.indexOf('--modes') + 1].split(',') : ['normal']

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

const rows = []
for (const mode of modesArg) {
  const cfg = scene(1, 1, mode)
  const w = new CandidateRoom(cfg)
  const a = w.flies[0]
  const targetMs = Math.round(hoursArg * 3600 * 1000)
  const t0 = Date.now()
  let lastPrint = t0
  const startWater = a.thermal.water
  const startEnergy = a.e
  const samples = []
  while (w.ms < targetMs && a.alive) {
    w.step()
    if (w.ms % (300 * 1000) === 0) {
      samples.push({
        min: w.ms / 60000,
        alive: a.alive,
        water: +a.thermal.water.toFixed(4),
        energy: +a.e.toFixed(4),
        foodNL: +a.stats.foodNL.toFixed(3),
        waterNL: +a.stats.waterNL.toFixed(3),
        flights: a.thorax?.air?.total ?? a.stats.flights,
      })
    }
    const now = Date.now()
    if (now - lastPrint > 15000) {
      console.log(`[survival-pilot] ${mode} sim=${(w.ms / 60000).toFixed(1)}min wall=${((now - t0) / 1000).toFixed(1)}s w=${a.thermal.water.toFixed(3)} e=${a.e.toFixed(3)} foodNL=${a.stats.foodNL.toFixed(1)} waterNL=${a.stats.waterNL.toFixed(1)}`)
      lastPrint = now
    }
  }
  const wallSec = +((Date.now() - t0) / 1000).toFixed(2)
  const row = {
    mode,
    targetHours: hoursArg,
    elapsedHours: +(w.ms / 3600000).toFixed(4),
    wallSeconds: wallSec,
    est48hHoursWall: +((wallSec / Math.max(0.001, w.ms / 3600000)) * 48 / 3600).toFixed(2),
    alive: a.alive,
    cause: a.cause ?? null,
    startWater: +startWater.toFixed(4),
    endWater: +a.thermal.water.toFixed(4),
    startEnergy: +startEnergy.toFixed(4),
    endEnergy: +a.e.toFixed(4),
    foodNL: +a.stats.foodNL.toFixed(3),
    waterNL: +a.stats.waterNL.toFixed(3),
    flights: a.thorax?.air?.total ?? a.stats.flights,
    maxError: w.maxError,
    samples,
  }
  rows.push(row)
  console.log('[survival-pilot] DONE:', JSON.stringify(row))
  globalThis.gc?.()
}

const report = {
  gitHead,
  gitDirty,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  note: 'Continuous Habitat + UnifiedLocalCircuit pilot; does NOT overwrite frozen results/survival3/.',
  rows,
}
if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
