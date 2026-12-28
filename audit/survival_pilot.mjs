// Reproducible continuous autonomous survival pilot & checkpointed multi-hour runner
// for CandidateRoom (unified MaleCNS circuit) on survival3/layout.mjs scenes.
//
// Usage examples:
//   # Default 15-min matched controls (normal, noFood, noWater)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --quick --out results/audit/phase11_survival_15m.json
//   # Reproducible 15-min multi-need foraging state (e=0.34, water=0.62)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=512 audit/survival_pilot.mjs --foraging --hours 0.25 --out results/audit/phase11_survival_foraging15m.json
//   # Explicit cross-process resume with extendable milestones (never resets individual!)
//   CYBER_CNS_MMAP=1 node --expose-gc --max-old-space-size=256 audit/survival_pilot.mjs --mode normal --resume /tmp/cyber-longrun-b11a2ca/normal_work --checkpoint-dir /tmp/cyber-longrun-b11a2ca/normal_work --milestones 6,15,24,48 --out /tmp/cyber-longrun-b11a2ca/b11a2ca_normal.json
//
// Never modifies results/survival3/ or habitat/world.mjs.
// CandidateRoom embeds the registered sensory circuit for all adult males.
import { makeTrace } from './survival_trace.mjs'
import { specimenVersion } from './survival_version.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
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
const milestonesArg = flagVal('--milestones')
const milestones = milestonesArg
  ? milestonesArg.split(',').map(Number).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  : []
const hours =
  hoursArg !== null
    ? Number(hoursArg)
    : milestones.length
      ? milestones[milestones.length - 1]
      : quickOnly
        ? 0.25
        : 0.25
const initEnergyArg = flagVal('--init-energy')
const initWaterArg = flagVal('--init-water')
const initEnergy = initEnergyArg !== null ? Number(initEnergyArg) : foraging ? 0.34 : null
const initWater = initWaterArg !== null ? Number(initWaterArg) : foraging ? 0.62 : null
const ckptDir = flagVal('--checkpoint-dir')
const resumePath = flagVal('--resume')
const ckptIntervalHours = Number(flagVal('--checkpoint-interval-hours', '1'))

if (!Number.isFinite(hours) || hours <= 0) throw Error(`invalid --hours=${hoursArg}`)
if (!Number.isFinite(ckptIntervalHours) || ckptIntervalHours <= 0) throw Error(`invalid --checkpoint-interval-hours`)

const modes =
  modeArg === 'all'
    ? ['normal', 'noFood', 'noWater']
    : modeArg.split(',').map((s) => s.trim()).filter(Boolean)

if (resumePath && modes.length !== 1) {
  throw Error(`--resume requires exactly one --mode (got: ${modes.join(',')})`)
}

let gitHead = 'unknown'
let gitDirty = null
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ unified/world.mjs package.json', {
    encoding: 'utf8',
  }).trim()
  gitDirty = st.length > 0
} catch {}

const fileSha = (rel) =>
  createHash('sha256')
    .update(readFileSync(new URL(rel, import.meta.url)))
    .digest('hex')

const candidateSha256 = fileSha('../thirst_circuit/candidate.mjs')
const checkpointSha256 = fileSha('../thirst_circuit/checkpoint.mjs')
const circuitSha256 = fileSha('../thirst_circuit/circuit.json')
const worldSha256 = fileSha('../unified/world.mjs')

// Preserve the direct legacy hashes and also distinguish changes to dependencies.
const runtime = specimenVersion()
const { runtimeSha256 } = runtime
if (runtime.dirty.length) {
  gitDirty = true
  if (ckptDir || resumePath) throw Error('Use an isolated, clean code checkout for checkpointed trials: ' + runtime.dirty.join(', '))
}

// Known frozen b11a2ca legacy v1 checkpoint compatibility record (Phase 10 2.00 h archive).
const LEGACY_B11A2CA = {
  tag: 'b42bb0bcd7fd4311',
  gitHead: 'b11a2ca',
}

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

// Version-stable compatibility tag: excludes gitHead (doc commits) and target --hours!
function makeCompatTag(mode, cfg) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        format: 'cand-ckpt-v2',
        node: process.versions.node,
        candidateSha256,
        checkpointSha256,
        circuitSha256,
        worldSha256,
        runtimeSha256,
        mode,
        seed: cfg.seed,
        initEnergy,
        initWater,
      }),
    )
    .digest('hex')
    .slice(0, 16)
}

function loadResumeHead(pathArg) {
  if (!existsSync(pathArg)) throw Error(`resume path not found: ${pathArg}`)
  const st = statSync(pathArg)
  if (st.isDirectory()) {
    const headFile = join(pathArg, 'state.json')
    if (!existsSync(headFile)) throw Error(`resume directory missing state.json: ${pathArg}`)
    const head = JSON.parse(readFileSync(headFile, 'utf8'))
    const ckptFile = join(pathArg, head.name)
    if (!existsSync(ckptFile)) throw Error(`resume checkpoint file missing: ${ckptFile}`)
    return { dir: pathArg, head, ckptFile }
  }
  const dir = dirname(pathArg)
  const headFile = join(dir, 'state.json')
  const head = existsSync(headFile) ? JSON.parse(readFileSync(headFile, 'utf8')) : { name: pathArg, tag: null }
  return { dir, head, ckptFile: pathArg }
}

function buildRow({ label, mode, tag, compatTag, runCkptDir, targetHours, w, meta, wallSec, startWater, startEnergy }) {
  const a = w.flies[0]
  const elapsedHours = +(w.ms / 3600000).toFixed(4)
  return {
    label,
    mode,
    tag,
    compatTag,
    checkpointDir: runCkptDir,
    initEnergy,
    initWater,
    targetHours,
    elapsedHours,
    wallSeconds: wallSec,
    secPerSimHour: +(wallSec / Math.max(1e-4, elapsedHours)).toFixed(2),
    est48hHoursWall: +((wallSec / Math.max(1e-4, elapsedHours)) * 48 / 3600).toFixed(2),
    alive: a.alive,
    cause: a.vital?.cause ?? a.cause ?? null,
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
    solitary: meta.solitary ?? null,
    foodMeals: a.stats.foodMeals, waterMeals: a.stats.waterMeals,
    samples: meta.samples,
  }
}

function writeReport(targetPath, rows) {
  if (!targetPath) return
  const report = {
    gitHead,
    gitDirty,
    candidateSha256,
    checkpointSha256,
    circuitSha256,
    worldSha256,
    runtimeSha256,
    timestamp: new Date().toISOString(),
    command: `node audit/survival_pilot.mjs ${args.join(' ')}`.trim(),
    note: 'Continuous Habitat + UnifiedLocalCircuit autonomous survival pilot with SHA-256 checkpoint/resume; does NOT overwrite frozen results/survival3/.',
    allAlive: rows.every((r) => r.alive),
    nanFree: rows.every((r) => r.nanFree),
    rows,
  }
  mkdirSync(dirname(targetPath), { recursive: true })
  atomicWrite(targetPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', targetPath)
}

function runTrial({ label, mode, hours: targetHours }) {
  const cfg = makeCfg(mode)
  const compatTag = makeCompatTag(mode, cfg)
  let saveTag = compatTag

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
      compatTag,
      win: null,
    },
  })

  // Stable directory name across extendable --hours (excludes gitHead and --hours).
  const runCkptDir = resumePath
    ? (ckptDir || (statSync(resumePath).isDirectory() ? resumePath : dirname(resumePath)))
    : ckptDir
      ? join(ckptDir, `${label}_${mode}_${compatTag}`)
      : null
  const headPath = runCkptDir ? join(runCkptDir, 'state.json') : null

  let state = null
  let prevCkptName = null

  if (resumePath) {
    const { head, ckptFile } = loadResumeHead(resumePath)
    if (head.mode && head.mode !== mode) {
      throw Error(`incompatible checkpoint mode: checkpoint=${head.mode}, requested=${mode}`)
    }
    if (head.compat?.runtimeSha256 !== runtimeSha256)
      throw Error('incompatible simulation dependencies. Use the original commit for archived checkpoints')
    const bytes = readFileSync(ckptFile)
    if (head.tag === LEGACY_B11A2CA.tag && head.gitHead === LEGACY_B11A2CA.gitHead) {
      // Explicit legacy v1 checkpoint verification: REQUIRE head.compat AND matching core hashes before restore.
      if (!head.compat) {
        throw Error('refusing to load checkpoint without verified compat hashes (legacy v1 missing compat metadata)')
      }
      if (
        head.compat.candidateSha256 !== candidateSha256 ||
        head.compat.checkpointSha256 !== checkpointSha256 ||
        head.compat.circuitSha256 !== circuitSha256 ||
        head.compat.worldSha256 !== worldSha256 ||
        (head.compat.node && head.compat.node !== process.versions.node)
      ) {
        throw Error('refusing to load checkpoint: compat hashes or node version do not match current runtime')
      }
      state = restoreCandidate(bytes, factory, LEGACY_B11A2CA.tag)
      saveTag = compatTag
      console.log(`[survival] LEGACY-RESUMED ${label}/${mode} at ${(state.w.ms / 3600000).toFixed(4)} h from ${ckptFile} (upgrading saveTag ${LEGACY_B11A2CA.tag} -> ${compatTag})`)
    } else if (head.tag === compatTag) {
      if (!head.compat) {
        throw Error('refusing to load checkpoint without verified compat hashes')
      }
      if (
        head.compat.candidateSha256 !== candidateSha256 ||
        head.compat.checkpointSha256 !== checkpointSha256 ||
        head.compat.circuitSha256 !== circuitSha256 ||
        head.compat.worldSha256 !== worldSha256 ||
        (head.compat.node && head.compat.node !== process.versions.node)
      ) {
        throw Error('refusing to load checkpoint: compat hashes or node version do not match current runtime')
      }
      state = restoreCandidate(bytes, factory, compatTag)
      console.log(`[survival] RESUMED ${label}/${mode} at ${(state.w.ms / 3600000).toFixed(4)} h from ${ckptFile}`)
    } else {
      throw Error(`incompatible checkpoint tag: checkpoint=${head.tag}, expected=${compatTag} (refusing to restart from zero)`)
    }
    prevCkptName = head.name
    if (!Array.isArray(state.meta.restores)) state.meta.restores = []
    state.meta.restores.push({ ms: state.w.ms, at: new Date().toISOString(), from: ckptFile, prevTag: head.tag })
    // Legacy v1 checkpoint saved prior to incrementing checkpointsSaved; repair count honestly only on load if missing.
    if (head.tag === LEGACY_B11A2CA.tag && state.meta.checkpointsSaved === 0 && state.w.ms >= 3600000) {
      state.meta.checkpointsSaved = Math.floor(state.w.ms / 3600000)
    }
  } else if (runCkptDir) {
    mkdirSync(runCkptDir, { recursive: true })
    if (existsSync(headPath)) {
      const head = JSON.parse(readFileSync(headPath, 'utf8'))
      if (head.tag !== compatTag || head.compat?.runtimeSha256 !== runtimeSha256) {
        throw Error(`existing checkpoint in ${runCkptDir} has incompatible tag ${head.tag} !== ${compatTag}`)
      }
      const bytes = readFileSync(join(runCkptDir, head.name))
      state = restoreCandidate(bytes, factory, compatTag)
      prevCkptName = head.name
      state.meta.restores.push({ ms: state.w.ms, at: new Date().toISOString(), from: join(runCkptDir, head.name), prevTag: head.tag })
      console.log(`[survival] AUTO-RESUMED ${label}/${mode} at ${(state.w.ms / 3600000).toFixed(4)} h from ${head.name}`)
    }
  }

  if (runCkptDir) mkdirSync(runCkptDir, { recursive: true })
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
  const milestoneMsList = milestones.map((h) => ({ h, ms: Math.round(h * 3600 * 1000) })).filter((m) => m.ms > w.ms && m.ms <= targetMs)
  let nextMilestoneIdx = 0
  let nextCkptMs = runCkptDir ? (Math.floor(w.ms / ckptEveryMs) + 1) * ckptEveryMs : Infinity

  const t0 = Date.now()
  let lastPrint = t0

  const saveCheckpointNow = () => {
    if (!runCkptDir) return null
    meta.wallSecondsPrior += (Date.now() - t0) / 1000
    meta.checkpointsSaved++
    const name = `${w.ms}.v8.gz`
    const ckptBytes = saveCandidate(state, saveTag)
    atomicWrite(join(runCkptDir, name), ckptBytes)
    atomicWrite(
      headPath,
      JSON.stringify(
        {
          format: 'cand-ckpt-v2',
          name,
          ms: w.ms,
          hours: +(w.ms / 3600000).toFixed(4),
          tag: saveTag,
          gitHead,
          mode,
          seed: cfg.seed,
          initEnergy,
          initWater,
          checkpointsSaved: meta.checkpointsSaved,
          compat: { candidateSha256, checkpointSha256, circuitSha256, worldSha256, runtimeSha256, node: process.versions.node },
          savedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
    )
    if (prevCkptName && prevCkptName !== name) rmSync(join(runCkptDir, prevCkptName), { force: true })
    prevCkptName = name
    meta.wallSecondsPrior -= (Date.now() - t0) / 1000
    console.log(
      `[survival] CKPT ${label}/${mode} sim=${(w.ms / 3600000).toFixed(4)}h n=${meta.checkpointsSaved} bytes=${ckptBytes.length} light=${w.light} ev=${w.firedScheduledEvents?.length ?? 0}`,
    )
    globalThis.gc?.()
    return ckptBytes.length
  }

  const resetWin = () => ({
    ticks: 0,
    nearWaterTicks: 0,
    nearFoodTicks: 0,
    footWaterTicks: 0,
    footSweetTicks: 0,
    lipTouchTicks: 0,
    airTicks: 0,
    wakeSum: 0,
    er5Sum: 0,
    startWater: a.thermal.water,
    startEnergy: a.e,
    startWaterNL: a.stats.waterNL,
    startFoodNL: a.stats.foodNL,
    startFlights: a.thorax?.air?.total ?? a.stats.flights,
  })
  if (!meta.win) meta.win = resetWin()

  const activity = makeTrace(w, meta)
  while (w.ms < targetMs && a.alive) {
    activity?.before()
    w.step()
    activity?.after()
    meta.totalTicks++
    const win = meta.win
    win.ticks++
    if (w.food?.length) {
      let nearW = false, nearF = false
      for (let j = 0; j < w.food.length; j++) {
        const f = w.food[j]
        if (!(f.amount > 0)) continue
        const edgeDist = Math.hypot(a.x - f.x, a.y - f.y) - (f.r ?? 0)
        if (edgeDist <= 3) {
          if (f.pure) nearW = true
          else nearF = true
        }
      }
      if (nearW) win.nearWaterTicks++
      if (nearF) win.nearFoodTicks++
    }
    if ((a.stimulus.waterFoot ?? 0) > 0.05) win.footWaterTicks++
    const tars = a.stimulus.tarsal
    if (tars && Math.max(tars[0], tars[1], tars[2], tars[3], tars[4], tars[5]) > 0.05) win.footSweetTicks++
    if ((a.stimulus.lipTouch?.[0] ?? 0) + (a.stimulus.lipTouch?.[1] ?? 0) > 0) win.lipTouchTicks++
    if (a.airborne || (a.z > 0.6 && (a.stimulus.foot ?? 1) < 0.1 && (a.brain.flight ?? 0) > 0.05)) win.airTicks++
    win.wakeSum += a.sleep?.wake ?? 1
    win.er5Sum += a.sleep?.ring ?? 0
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
      const flNow = a.thorax?.air?.total ?? a.stats.flights
      const wt = Math.max(1, win.ticks)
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
        flights: flNow,
        eventsFired: w.firedScheduledEvents?.length ?? 0,
        nearWaterTicks: win.nearWaterTicks,
        nearFoodTicks: win.nearFoodTicks,
        footWaterTicks: win.footWaterTicks,
        footSweetTicks: win.footSweetTicks,
        lipTouchTicks: win.lipTouchTicks,
        waterIntakeDeltaNL: +(a.stats.waterNL - win.startWaterNL).toFixed(3),
        foodIntakeDeltaNL: +(a.stats.foodNL - win.startFoodNL).toFixed(3),
        waterDelta: +(a.thermal.water - win.startWater).toFixed(4),
        energyDelta: +(a.e - win.startEnergy).toFixed(4),
        airTicks: win.airTicks,
        flightDelta: flNow - win.startFlights,
        wakeMean: +(win.wakeSum / wt).toFixed(4),
        er5Mean: +(win.er5Sum / wt).toFixed(4),
      })
      meta.win = resetWin()
    }
    const atMilestone = nextMilestoneIdx < milestoneMsList.length && w.ms >= milestoneMsList[nextMilestoneIdx].ms
    if (runCkptDir && (w.ms >= nextCkptMs || atMilestone || w.ms >= targetMs) && a.alive) {
      saveCheckpointNow()
      while (nextCkptMs <= w.ms) nextCkptMs += ckptEveryMs
    }
    if (atMilestone) {
      const m = milestoneMsList[nextMilestoneIdx++]
      const wallSecNow = +(meta.wallSecondsPrior + (Date.now() - t0) / 1000).toFixed(2)
      const mRow = buildRow({ label, mode, tag: saveTag, compatTag, runCkptDir, targetHours: m.h, w, meta, wallSec: wallSecNow, startWater, startEnergy })
      if (outPath) {
        const base = outPath.endsWith('.json') ? outPath.slice(0, -5) : outPath
        writeReport(`${base}_${m.h}h.json`, [mRow])
      }
      console.log(`[survival] MILESTONE ${m.h}h DONE:`, JSON.stringify({ h: m.h, alive: mRow.alive, w: mRow.endWater, e: mRow.endEnergy, fNL: mRow.foodNL, wNL: mRow.waterNL, fl: mRow.flights, light: w.light, ev: mRow.firedScheduledEvents.length, ckpt: mRow.checkpointsSaved }))
    }
    const now = Date.now()
    if (now - lastPrint > 30000) {
      console.log(
        `[survival] ${label}/${mode} sim=${(w.ms / 60000).toFixed(1)}min (${(w.ms / 3600000).toFixed(3)}h) wall=${((now - t0) / 1000).toFixed(1)}s w=${a.thermal.water.toFixed(3)} e=${a.e.toFixed(3)} fNL=${a.stats.foodNL.toFixed(1)} wNL=${a.stats.waterNL.toFixed(1)} fl=${a.thorax?.air?.total ?? a.stats.flights} light=${w.light} ev=${w.firedScheduledEvents?.length ?? 0}`,
      )
      lastPrint = now
    }
  }

  // Ensure a final checkpoint exists if the fly died before next scheduled checkpoint.
  if (runCkptDir && (!a.alive || prevCkptName !== `${w.ms}.v8.gz`)) {
    saveCheckpointNow()
  }

  const wallSec = +(meta.wallSecondsPrior + (Date.now() - t0) / 1000).toFixed(2)
  const row = buildRow({ label, mode, tag: saveTag, compatTag, runCkptDir, targetHours, w, meta, wallSec, startWater, startEnergy })
  console.log('[survival] DONE:', JSON.stringify(row))
  globalThis.gc?.()
  return row
}

const label = initEnergy !== null || initWater !== null ? 'foraging' : 'matched'
const rows = []
for (const mode of modes) {
  rows.push(runTrial({ label, mode, hours }))
}
writeReport(outPath, rows)
