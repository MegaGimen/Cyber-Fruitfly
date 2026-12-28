// Priority 4 same-version system audit on CandidateRoom (Unified MaleCNS circuit):
// 1. All 59 presets startup (12 steps) + conservation check.
// 2. REAL physical split-stream conditioning (w.carrier + physical sucrose floor):
//    5 arms: paired_0, paired_1 (swapped), unpaired_matched (EQUAL sugar reward delivered
//    during odor-free air intervals!), unpaired_no_reward (no sugar control), frozen plasticity.
//    Also runs an unrewarded split-stream behavioral test measuring physical yaw/turn toward paired odor.
// 3. Sleep / circadian rhythm component check on a REAL CandidateRoom fly's a.sleep (intact vs cut.ER5).
// 4. Egg-laying (w.deposited / w.brood) + separated developmental eclosion (emerge() inherits unified circuit).
// 5. Short 15 s social encounter / courtship / rivals conservation check with honest scalar-gate inventory.
import '../unified/native_node.mjs'
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import {presets,prepare,living} from '../integrated/room_catalog.mjs'
import {presets as historical} from '../integrated/scenes.mjs'
import { develop } from '../unified/time.mjs'
import {runConditioningArm} from './conditioning_arm.mjs'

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

// --- 1. All 59 presets startup & conservation ---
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

// --- 2. REAL physical split-stream conditioning (with matched-reward unpaired arm + behavioral turn test) ---
const paired0 = runConditioningArm('paired', 0)
const paired1 = runConditioningArm('paired', 1)
const unpairedMatched = runConditioningArm('unpaired_matched', 0)
const unpairedNoReward = runConditioningArm('unpaired_no_reward', 0)
const frozenArm = runConditioningArm('frozen', 0)
console.log(
  '[p4] learning:',
  JSON.stringify({ paired0, paired1, unpairedMatched, unpairedNoReward, frozenArm }),
)

// --- 3. Sleep / circadian component check using REAL fly a.sleep inside CandidateRoom ---
function runSleepOnFly(cutER5) {
  const cfg = prepare('open')
  if (cutER5) cfg.cut = { ...(cfg.cut ?? {}), ER5: true }
  const w = new CandidateRoom(cfg, { cut: cutER5 ? { ER5: true } : {} })
  const a = w.flies[0]
  a.sleep.pressure = 0.75
  for (let i = 0; i < 20; i++) a.sleep.step(60, { light: 0 }, w.cut)
  const row = {
    scope: 'component_check',
    cutER5,
    pressure: +a.sleep.pressure.toFixed(4),
    ringER5: +a.sleep.ring.toFixed(4),
    recruitmentEPG: +a.sleep.recruitment.toFixed(4),
    pressureSignal: +a.sleep.pressureSignal.toFixed(4),
  }
  globalThis.gc?.()
  return row
}
const sleepIntact = runSleepOnFly(false)
const sleepCutER5 = runSleepOnFly(true)
console.log('[p4] sleep (component check):', JSON.stringify({ intact: sleepIntact, cutER5: sleepCutER5 }))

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
    hasUnifiedCircuit: Boolean(emerged?.thirstCandidate?.circuit),
    afterRunMs: child.ms,
    maxError: child.maxError,
  }
}
globalThis.gc?.()
console.log('[p4] eggLaying:', JSON.stringify(eggLaying))
console.log('[p4] eclosion:', JSON.stringify(eclosion))

// --- 5. Short 15 s social encounter / courtship / rivals conservation check ---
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
    scope: 'short_conservation_check',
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
console.log('[p4] social (15s conservation check):', JSON.stringify(social))

const remainingScalarGates = [
  'cycle.mjs retains estimated receptor modulation, pCd and dopamine, pressure and arousal time constants.',
  'The combined flight inhibition, landing and mechanical gain still use aggregate currents.',
  'BANC and abdominal reflex circuits still include rate and transmitter estimates.',
  'Wing coordination, aggression and intromission require separate causal and physiological tests.',
  'Mixed-modality common-mode signals and the foreleg water response are candidate mechanisms.',
  'The archived Brain.update and gait lookup are excluded in the live candidate, see live_cycle and stride_pathway.',
]

const checks = {
  all51PresetsStartAndConserve: historical.length === 54 && living.length === 5 && startup.length === 59 && startup.length === presets.length && startup.every((r) => r.maxError < 1e-5),
  learningPairingSpecificAndMatchedReward:
    paired0.foodNL > 0 &&
    paired1.foodNL > 0 &&
    unpairedMatched.foodNL > 0 &&
    unpairedMatched.rewardDelivered > 0 &&
    unpairedNoReward.foodNL === 0 &&
    paired0.delta0minus1 > 0 &&
    paired1.delta0minus1 < 0 &&
    Math.abs(unpairedMatched.delta0minus1) < Math.abs(paired0.delta0minus1) &&
    frozenArm.changed === 0,
  sleepER5ComponentCausal: sleepIntact.recruitmentEPG > sleepCutER5.recruitmentEPG && sleepCutER5.ringER5 === 0,
  eggLayingVerified: eggLaying.deposited >= 1 && eggLaying.broodCount >= 1 && eggLaying.fertilizedAtStart,
  eclosionInheritsUnifiedCircuit: Boolean(eclosion && eclosion.emergedCount === 1 && eclosion.hasUnifiedCircuit),
  socialConservedShortRun: social.court.maxError < 1e-5 && social.rivals.maxError < 1e-5,
}
const allPassed = Object.values(checks).every(Boolean)
console.log('[p4] checks:', JSON.stringify(checks), 'allPassed=', allPassed)

const report = {
  gitHead,
  gitDirty,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  startupCount: startup.length,
  startup,
  learning: { paired0, paired1, unpairedMatched, unpairedNoReward, frozenArm },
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
