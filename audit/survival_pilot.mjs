// Real continuous multi-hour survival pilot attaching the exact UnifiedLocalCircuit
// to Habitat using survival3/layout.mjs scenes (normal + noFood deprivation control).
// Never modifies results/survival3/ or habitat/world.mjs.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Habitat } from '../habitat/world.mjs'
import { scene } from '../survival3/layout.mjs'
import { UnifiedLocalCircuit, ppk28Response, waterActivity } from '../thirst_circuit/candidate.mjs'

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

function attachUnified(w, a) {
  const b = a.brain
  const env = b.environment
  const unified = new UnifiedLocalCircuit()
  a.thirstCandidate = { circuit: unified, wallZeroHits: 0 }
  if (!b.channels) b.channels = unified
  for (const dish of w.food) {
    const mol = dish.pure ? 0 : (dish.sucroseMM ?? 0) / 1000
    dish.aqueous = ppk28Response(mol, w.cut)
    dish.waterActivity = waterActivity(mol)
  }
  b.oral = (s, _stretch, cut = {}) => {
    const mn9 = unified.stepForTick(w, a, s, cut)
    b.mn = mn9
    const m = b.mouth
    m.pump = mn9
    m.hinge = mn9 * Math.tanh(unified.mn4 * 1.8)
    const gate = s.oral?.gate ?? 1
    m.lab[0] = mn9 * Math.tanh(unified.labL * 1.8) * gate
    m.lab[1] = mn9 * Math.tanh(unified.labR * 1.8) * gate
    m.open = Math.min(1, Math.max(0, 1.4 * Math.max(0, m.hinge * 0.5 * (m.lab[0] + m.lab[1]))))
    b.feeding.update(s, m.pump, cut)
  }
  const origSense = env.sense.bind(env)
  env.sense = (s, cut) => {
    unified.stepForTick(w, a, s, cut)
    origSense(s, { ...cut, hygro: true, hygroOpponent: true })
    const thermalAvoid = cut.heatBridge ? 0 : env.avoid
    env.turn = Math.tanh(155 * thermalAvoid + (cut.DNa02 || cut.disconnect ? 0 : unified.dna02Turn))
    env.janu = 0
    env.sugarTurn = 0
    return env.turn
  }
  const origPremotor = env.premotor.bind(env)
  let visualHold = null
  env.premotor = (brain, s, cut) => {
    env.janu = 0
    origPremotor(brain, s, cut)
    env.explore = (2.1 * env.arousal + env.imprecision) * (1 - Math.min(1, Math.max(0, brain.brake)))
    visualHold = [s.wallL, s.wallR, s.front, env.explore]
    s.wallL = s.wallR = s.front = 0
    env.explore += unified.dna01Turn
    a.thirstCandidate.wallZeroHits++
  }
  const origAfferents = b.wings.afferents.bind(b.wings)
  b.wings.afferents = (s, legs, cut) => {
    if (visualHold) {
      ;[s.wallL, s.wallR, s.front, env.explore] = visualHold
      visualHold = null
    }
    return origAfferents(s, legs, cut)
  }
}

const rows = []
for (const mode of modesArg) {
  const cfg = scene(1, 1, mode)
  const w = new Habitat(cfg)
  const a = w.flies[0]
  attachUnified(w, a)
  const targetMs = Math.round(hoursArg * 3600 * 1000)
  const t0 = Date.now()
  let lastPrint = t0
  const startWater = a.thermal.water
  const startEnergy = a.e
  const samples = []
  while (w.ms < targetMs && a.alive) {
    w.step()
    if (w.ms % (600 * 1000) === 0) {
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
