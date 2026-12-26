// Reproducible continuous autonomous survival pilot & checkpointed multi-hour runner
// for CandidateRoom (unified 729-node MaleCNS circuit) on survival3/layout.mjs scenes.
//
// Usage examples:
//   # Default 15-min matched controls (normal, noFood, noWater)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --quick --out results/audit/phase10_survival_15m.json
//   # Reproducible 15-min multi-need foraging state (e=0.34, water=0.62)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --foraging --hours 0.25 --out results/audit/phase10_survival_foraging15m.json
//   # Checkpointed multi-hour run crossing dusk (12h) & scheduled events (auto-resumes if checkpoint exists)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --mode normal --hours 15 --checkpoint-dir /tmp/cyber-phase10-ckpt --checkpoint-interval-hours 1 --out results/audit/phase10_survival_long_normal.json
//
// Never modifies results/survival3/ or habitat/world.mjs.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { scene } from '../survival3/layout.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'

const args = process.argv.slice(2)
const flagVal = (name, fallback = null) => {
  const idx = args.indexOf(name)
  return idx >= 0 && args[idx + 1] !== undefined ? args[idx + 1] : fallback
}
const outPath = flagVal('--out')
const quickOnly = args.includes('--quick')
const foraging = args.includes('--foraging')
const modeArg = flagVal('--mode', 'all')
const hoursArg = flagVal('--hours')
const hours = hoursArg !== null ? Number(hoursArg) : quickOnly ? 0.25 : 0.25
const initEnergyArg = flagVal('--init-energy')
const initWaterArg = flagVal('--init-water')
const initEnergy = initEnergyArg !== null ? Number(initEnergyArg) : foraging ? 0.34 : null
const initWater = initWaterArg !== null ? Number(initWaterArg) : foraging ? 0.62 : null
const ckptDir = flagVal('--checkpoint-dir')
const ckptIntervalHours = Number(flagVal('--checkpoint-interval-hours', '1'))

if (!Number.isFinite(hours) || hours <= 0) throw Error(`invalid --hours=${hoursArg}`)
if (!Number.isFinite(ckptIntervalHours) || ckptIntervalHours <= 0) throw Error(`invalid --checkpoint-interval-hours`)

const modes =
  modeArg === 'all'
    ? ['normal', 'noFood', 'noWater']
    : modeArg.split(',').map((s) => s.trim()).filter(Boolean)

let gitHead = 'unknown'
let gitDirty = null
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ unified/world.mjs package.json', {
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

function atomicWrite(path, data) {
  const tmp = `${path}.${process.pid}.part`
  writeFileSync(tmp, data)
  renameSync(tmp, path)
}

function makeCfg(mode) {
  const cfg = scene(1, 1, mode)
  if (initEnergy !== null) cfg.flies[0].energy = initEnergy
  if (initWater !== null) cfg.flies[0].water = initWater
  return cfg
}

function runTrial({ label, mode, hours: targetHours }) {
  const cfg = makeCfg(mode)
  const tag = createHash('sha256')
    .update(JSON.stringify({ gitHead, candidateSha256, mode, initEnergy, initWater }))
    .digest('hex')
    .slice(0, 16)
  const factory = () => ({
    w: new CandidateRoom(cfg),
    meta: {
      restTicks: 0,
      totalTicks: 0,
      nanSeen: false,
      dayMs: 0,
      nightMs: 0,
      lastLight: null,
      dayNightTransitions: [],
      samples: [],
      checkpointsSaved: 0,
      restores: [],
      wallSecondsPrior: 0,
    },
  })

  const runCkptDir = ckptDir ? join(ckptDir, `${label}_${mode}_${tag}`) : null
  const headPath = runCkptDir ? join(runCkptDir, 'state.json') : null
  let state
  let prevCkptName = null
  if (runCkptDir) {
    mkdirSync(runCkptDir, { recursive: true })
    if (existsSync(headPath)) {
      const head = JSON.parse(readFileSync(headPath, 'utf8'))
      const bytes = readFileSync(join(runCkptDir, head.name))
      state = restoreCandidate(bytes, factory, tag)
      prevCkptName = head.name
      state.meta.restores.push({ ms: state.w.ms, at: new Date().toISOString() })
      console.log(`[survival] RESUMED ${label}/${mode} at ${(state.w.ms / 3600000).toFixed(3)} h from ${head.name}`)
    }
  }
  if (!state) state = factory()

  const { w, meta } = state
  const a = w.flies[0]
  if (meta.lastLight === null) meta.lastLight = w.light
  const startWater = meta.startWater ?? a.thermal.water
  const startEnergy = meta.startEnergy ?? a.e
  meta.startWater = startWater
  meta.startEnergy = startEnergy

  const targetMs = Math.round(targetHours * 3600 * 1000)
  const sampleEveryMs = targetHours > 1 ? 15 * 60 * 1000 : 5 * 60 * 1000
  const ckptEveryMs = Math.round(ckptIntervalHours * 3600 * 1000)
  let nextCkptMs = runCkptDir ? (Math.floor(w.ms / ckptEveryMs) + 1) * ckptEveryMs : Infinity
  const t0 = Date.now()
  let lastPrint = t0

  while (w.ms < targetMs && a.alive) {
    w.step()
    meta.totalTicks++
    if ((a.stimulus.wake ?? 1) < 0.5) meta.restTicks++
    if (w.light) meta.dayMs += 10
    else meta.nightMs += 10
    if (w.light !== meta.lastLight) {
      meta.dayNightTransitions.push({
        from: meta.lastLight,
        to: w.light,
        kind: meta.lastLight === 1 && w.light === 0 ? 'dusk' : 'dawn',
        ms: w.ms,
        hours: +(w.ms / 3600000).toFixed(4),
      })
      meta.lastLight = w.light
    }
    if (!Number.isFinite(a.x) || !Number.isFinite(a.e) || !Number.isFinite(a.thermal.water)) meta.nanSeen = true
    if (w.ms % sampleEveryMs === 0) {
      meta.samples.push({
        min: w.ms / 60000,
        hours: +(w.ms / 3600000).toFixed(3),
        light: w.light,
        alive: a.alive,
        water: +a.thermal.water.toFixed(4),
        energy: +a.e.toFixed(4),
        foodNL: +a.stats.foodNL.toFixed(3),
        waterNL: +a.stats.waterNL.toFixed(3),
        sips: a.digest?.sips ?? 0,
        flights: a.thorax?.air?.total ?? a.stats.flights,
        eventsFired: w.firedScheduledEvents?.length ?? 0,
      })
    }
    if (runCkptDir && w.ms >= nextCkptMs && w.ms < targetMs && a.alive) {
      meta.wallSecondsPrior += (Date.now() - t0) / 1000
      const name = `${w.ms}.v8.gz`
      const ckptBytes = saveCandidate(state, tag)
      meta.checkpointsSaved++
      atomicWrite(join(runCkptDir, name), ckptBytes)
      atomicWrite(
        headPath,
        JSON.stringify({ name, ms: w.ms, tag, gitHead, mode, savedAt: new Date().toISOString() }, null, 2) + '\n',
      )
      if (prevCkptName && prevCkptName !== name) rmSync(join(runCkptDir, prevCkptName), { force: true })
      prevCkptName = name
      // Reset wall timer anchor so wallSecondsPrior never double-counts
      meta.wallSecondsPrior -= (Date.now() - t0) / 1000
      nextCkptMs += ckptEveryMs
      console.log(
        `[survival] CKPT ${label}/${mode} sim=${(w.ms / 3600000).toFixed(2)}h bytes=${ckptBytes.length} light=${w.light} ev=${w.firedScheduledEvents?.length ?? 0}`,
      )
      globalThis.gc?.()
    }
    const now = Date.now()
    if (now - lastPrint > 30000) {
      console.log(
        `[survival] ${label}/${mode} sim=${(w.ms / 60000).toFixed(1)}min (${(w.ms / 3600000).toFixed(2)}h) wall=${((now - t0) / 1000).toFixed(1)}s w=${a.thermal.water.toFixed(3)} e=${a.e.toFixed(3)} fNL=${a.stats.foodNL.toFixed(1)} wNL=${a.stats.waterNL.toFixed(1)} fl=${a.thorax?.air?.total ?? a.stats.flights} light=${w.light}`,
      )
      lastPrint = now
    }
  }

  const wallSec = +(meta.wallSecondsPrior + (Date.now() - t0) / 1000).toFixed(2)
  const elapsedHours = +(w.ms / 3600000).toFixed(4)
  const row = {
    label,
    mode,
    tag,
    checkpointDir: runCkptDir,
    initEnergy,
    initWater,
    targetHours,
    elapsedHours,
    wallSeconds: wallSec,
    secPerSimHour: +(wallSec / Math.max(1e-4, elapsedHours)).toFixed(2),
    est48hHoursWall: +((wallSec / Math.max(1e-4, elapsedHours)) * 48 / 3600).toFixed(2),
    alive: a.alive,
    cause: a.cause ?? null,
    nanFree: !meta.nanSeen,
    startWater: +startWater.toFixed(4),
    endWater: +a.thermal.water.toFixed(4),
    startEnergy: +startEnergy.toFixed(4),
    endEnergy: +a.e.toFixed(4),
    foodNL: +a.stats.foodNL.toFixed(3),
    waterNL: +a.stats.waterNL.toFixed(3),
    sips: a.digest?.sips ?? 0,
    flights: a.thorax?.air?.total ?? a.stats.flights,
    restFrac: +(meta.restTicks / Math.max(1, meta.totalTicks)).toFixed(4),
    dayMs: meta.dayMs,
    nightMs: meta.nightMs,
    dayNightTransitions: meta.dayNightTransitions,
    firedScheduledEvents: w.firedScheduledEvents ?? [],
    checkpointsSaved: meta.checkpointsSaved,
    restores: meta.restores,
    maxError: w.maxError,
    samples: meta.samples,
  }
  console.log('[survival] DONE:', JSON.stringify(row))
  globalThis.gc?.()
  return row
}

const label =
  initEnergy !== null || initWater !== null
    ? `foraging_${hours}h`
    : `matched_${hours}h`
const rows = []
for (const mode of modes) {
  rows.push(runTrial({ label, mode, hours }))
}

const report = {
  gitHead,
  gitDirty,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  command: `node audit/survival_pilot.mjs ${args.join(' ')}`.trim(),
  note: 'Continuous Habitat + UnifiedLocalCircuit autonomous survival pilot with SHA-256 checkpoint/resume; does NOT overwrite frozen results/survival3/.',
  allAlive: rows.every((r) => r.alive),
  nanFree: rows.every((r) => r.nanFree),
  rows,
}
if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
