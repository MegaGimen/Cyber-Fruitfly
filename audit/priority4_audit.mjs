// Priority 4 same-version system audit on CandidateRoom (P1 + P2 + P3 active):
// 1. All 51 presets startup (12 steps) + conservation check.
// 2. Learning / conditioning (Forager MB) intact vs frozen plasticity control.
// 3. Sleep / circadian rhythm (SleepCircuit ER5/ExR1/EPG) intact vs cut.ER5.
// 4. Egg-laying (w.deposited / w.brood / reproductive ledger) + developmental eclosion
//    (separated brood -> emerge() -> verify thirstCandidate P1+P2+P3 installed + 1s run).
// 5. Social encounter / courtship / rivals with honest inventory of connectome-grounded
//    subcircuits vs remaining scalar behavioral gates.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { presets, prepare } from '../integrated/scenes.mjs'
import { develop } from '../unified/time.mjs'
import { SleepCircuit } from '../physiology/sleep.mjs'

let gitHead = 'unknown'
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
} catch {}

// --- 1. All 51 presets startup & conservation ---
const startup = []
for (const [key] of presets) {
  const w = new CandidateRoom(prepare(key))
  for (let i = 0; i < 12; i++) {
    w.step()
    for (const a of w.flies) {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z))
      assert.ok(Number.isFinite(a.thermal.water) && Number.isFinite(a.e))
    }
  }
  assert.ok(w.maxError < 1e-5, `startup ${key} maxError=${w.maxError}`)
  startup.push({ key, adults: w.flies.length, alive: w.flies.filter((a) => a.alive).length, maxError: w.maxError })
  globalThis.gc?.()
}
console.log(`[p4] startup: ${startup.length}/${presets.length} presets OK`)

// --- 2. Learning / MB plasticity (intact vs frozen control) ---
function runLearningCase(frozen) {
  const cfg = prepare('fruit')
  cfg.memory = true
  if (frozen) cfg.cut = { ...(cfg.cut ?? {}), frozen: true }
  const w = new CandidateRoom(cfg, { cut: frozen ? { frozen: true } : {} })
  const a = w.flies[0]
  // Apply realistic odor + sugar experience ticks directly through the same Forager MB
  let yawSum = 0
  for (let i = 0; i < 1500; i++) {
    // Provide alternating odor plume / sugar ingestion feedback consistent with foraging
    if (i >= 100 && i < 600) {
      a.stimulus.odorL[0] = 0.8
      a.stimulus.odorR[0] = 0.4
      a.stimulus.ingestedSugar = 0.7
    } else if (i >= 700 && i < 1200) {
      a.stimulus.odorL[1] = 0.7
      a.stimulus.odorR[1] = 0.5
      a.stimulus.ingestedSugar = 0
    }
    w.step()
    yawSum += Math.abs(a.yaw)
  }
  const m = a.memory
  const row = {
    frozen,
    writes: m?.writes ?? 0,
    changed: m?.mb ? m.mb.changes().reduce((s, r) => s + r.n, 0) : 0,
    probe0: m ? +m.probe(0).toFixed(5) : null,
    probe1: m ? +m.probe(1).toFixed(5) : null,
    endYaw: +a.yaw.toFixed(5),
    yawSum: +yawSum.toFixed(4),
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}
const learningIntact = runLearningCase(false)
const learningFrozen = runLearningCase(true)
console.log('[p4] learning:', JSON.stringify({ intact: learningIntact, frozen: learningFrozen }))

// --- 3. Sleep / circadian rhythm (SleepCircuit ER5/ExR1/EPG) ---
function runSleepProbe(cutER5) {
  const sc = new SleepCircuit({ zeitgeber: 0, pressure: 0.75 })
  for (let i = 0; i < 20; i++) sc.step(60, { light: 0 }, cutER5 ? { ER5: true } : {})
  return {
    cutER5,
    pressure: +sc.pressure.toFixed(4),
    ringER5: +sc.ring.toFixed(4),
    recruitmentEPG: +sc.recruitment.toFixed(4),
    pressureSignal: +sc.pressureSignal.toFixed(4),
  }
}
const sleepIntact = runSleepProbe(false)
const sleepCutER5 = runSleepProbe(true)
console.log('[p4] sleep:', JSON.stringify({ intact: sleepIntact, cutER5: sleepCutER5 }))

// --- 4. Egg-laying + separated brood development & adult eclosion (emerge()) ---
const layW = new CandidateRoom(prepare('lay'))
const female = layW.flies[0]
const fertilizedAtStart = Boolean(female.reproductive?.tract?.uterus?.fertilized)
while (!layW.deposited && layW.ms < 60000 && female.alive) layW.step()
const eggLaying = {
  fertilizedAtStart,
  deposited: layW.deposited ?? 0,
  broodCount: layW.brood?.length ?? 0,
  firstEggMs: layW.deposited ? layW.ms : null,
  maxError: layW.maxError,
}
let eclosion = null
if (layW.deposited) {
  const egg = layW.brood[0]
  const child = new CandidateRoom({ ...prepare('lay'), flies: [], brood: [egg], initialMs: layW.ms })
  while (!child.flies.length && child.brood[0].stage < 5) {
    const q = child.brood[0]
    const dt = Math.min(3600000, Math.max(1, Math.ceil((q.span - q.elapsed) * 1000)))
    child.ms += dt
    child.t = child.ms / 1000
    develop(child, dt / 1000)
  }
  const emerged = child.flies[0]
  for (let i = 0; i < 100 && emerged; i++) child.step()
  assert.ok(child.maxError < 1e-5, `eclosion child maxError=${child.maxError}`)
  eclosion = {
    emergedCount: child.flies.length,
    sex: emerged?.sex ?? null,
    hasThirstCandidate: Boolean(emerged?.thirstCandidate),
    hasOralCircuit: Boolean(emerged?.thirstCandidate?.oral),
    hasHygroCircuit: Boolean(emerged?.thirstCandidate?.hygro),
    hasVisualDrive: Boolean(emerged?.thirstCandidate?.visual),
    afterRunMs: child.ms,
    maxError: child.maxError,
  }
}
globalThis.gc?.()
console.log('[p4] eggLaying:', JSON.stringify(eggLaying))
console.log('[p4] eclosion:', JSON.stringify(eclosion))

// --- 5. Social encounter / courtship / rivals ---
function runSocial(scene, steps = 1500) {
  const w = new CandidateRoom(prepare(scene))
  const peakP1 = w.flies.map(() => 0)
  const peakSong = w.flies.map(() => 0)
  const peakMate = w.flies.map(() => 0)
  for (let i = 0; i < steps; i++) {
    w.step()
    w.flies.forEach((a, j) => {
      if (a.brain.P1 > peakP1[j]) peakP1[j] = a.brain.P1
      if (a.brain.songMotor > peakSong[j]) peakSong[j] = a.brain.songMotor
      if (a.brain.mate > peakMate[j]) peakMate[j] = a.brain.mate
    })
  }
  assert.ok(w.maxError < 1e-5, `social ${scene} maxError=${w.maxError}`)
  const row = {
    scene,
    durationS: w.ms / 1000,
    flies: w.flies.length,
    alive: w.flies.filter((a) => a.alive).length,
    maxP1: +Math.max(...peakP1).toFixed(4),
    maxSong: +Math.max(...peakSong).toFixed(4),
    maxMate: +Math.max(...peakMate).toFixed(4),
    maxContacts: +Math.max(...w.flies.map((a) => a.stats.contacts)).toFixed(4),
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}
const social = { court: runSocial('court'), rivals: runSocial('rivals') }
console.log('[p4] social:', JSON.stringify(social))

const remainingScalarGates = [
  'endocrine/brain.mjs: P1 (1.38*chem + 0.23*tyramine + 0.25*crz + 0.48*peak + 0.35*dopamine - 1.4*tyrR - 1.3*satiety)',
  'endocrine/brain.mjs: rest, grooming, songMotor, mate, ovi scalar fire() gates',
  'habitat/controller.mjs: advance/brake/landing scalar priority composition',
  'habitat/controller.mjs: 1.45*m.sugarTurn*(1 - s.biT*s.thirst) mixing weight (sugarTurn itself now comes from oral.sugarRelayActivity)',
  'unified/rivals.mjs: aggression downstream motor circuit unverified (no scripted attack template used)',
  'habitat/gait.mjs: precomputed 273-state leg gait lookup (42-joint realtime muscles remain standalone)',
]

const checks = {
  all51PresetsStartAndConserve: startup.length === presets.length && startup.every((r) => r.maxError < 1e-5),
  learningPlasticityActiveAndFrozenStopsWrites: learningIntact.writes > 0 && learningIntact.changed > 0 && learningFrozen.changed === 0,
  sleepER5CircuitCausal: sleepIntact.recruitmentEPG > sleepCutER5.recruitmentEPG && sleepCutER5.ringER5 === 0,
  eggLayingVerified: eggLaying.deposited >= 1 && eggLaying.broodCount >= 1 && eggLaying.fertilizedAtStart,
  eclosionInheritsAllCircuits: Boolean(
    eclosion && eclosion.emergedCount === 1 && eclosion.hasOralCircuit && eclosion.hasHygroCircuit && eclosion.hasVisualDrive,
  ),
  socialConserved: social.court.maxError < 1e-5 && social.rivals.maxError < 1e-5,
}
const allPassed = Object.values(checks).every(Boolean)
console.log('[p4] checks:', JSON.stringify(checks), 'allPassed=', allPassed)

const report = {
  gitHead,
  timestamp: new Date().toISOString(),
  startupCount: startup.length,
  startup,
  learning: { intact: learningIntact, frozen: learningFrozen },
  sleep: { intact: sleepIntact, cutER5: sleepCutER5 },
  eggLaying,
  eclosion,
  social,
  remainingScalarGates,
  checks,
  allPassed,
}

const outIdx = process.argv.indexOf('--out')
const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null
if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}
if (!allPassed) process.exitCode = 1
