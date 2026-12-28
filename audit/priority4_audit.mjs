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
import { receptor } from '../learning/memory.mjs'
import { odors } from '../learning/experience.mjs'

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
const dm1 = odors.map((odor) => receptor(odor)[0])
const air = [
  [1, 0],
  [0, 1],
  [0, 0],
]
const mean = (arr) => arr.reduce((s, x) => s + x, 0) / arr.length
function runConditioningArm(arm, first, seed = 71643) {
  const cfg = {
    seed,
    food: [{ x: 4000, y: 0, r: 1500, units: 30, molarity: 0.7, aroma: 0 }],
    flies: [{ sex: 'M', energy: 0.32, water: 0.94, x: -3, y: 0, yaw: 0 }],
  }
  const w = new CandidateRoom(cfg)
  if (arm === 'frozen') {
    w.cut.frozen = true
    w.dark.frozen = true
  }
  const a = w.flies[0]
  const m = a.memory
  const expose = (ms, l = 2, r = l, sugar = false) => {
    w.carrier = { left: air[l], right: air[r], dm1 }
    w.food[0].x = sugar ? 0 : 4000
    const end = w.ms + ms
    let rew = 0
    let yaw = 0
    let steer = 0
    while (w.ms < end) {
      const dt = w.stepUntil(end) * 0.001
      rew += m.reward * dt
      yaw += a.turn * dt
      steer += a.brain.steer * dt
    }
    return { rew, yaw, steer }
  }
  let rewardDelivered = 0
  for (let k = 0; k < 2; k++) {
    const rev = !!(k % 2)
    for (const give of [rev, !rev]) {
      const l = give ? first : 1 - first
      if (arm === 'unpaired_matched') {
        // Equal sugar reward duration delivered strictly in odor-free clean air (temporal offset!)
        expose(750, 2, 2, false)
        if (give) {
          rewardDelivered += expose(1500, 2, 2, true).rew
          expose(750, 2, 2, false)
        }
        expose(1500, l, l, false)
      } else {
        expose(750)
        rewardDelivered += expose(1500, l, l, give && arm !== 'unpaired_no_reward').rew
      }
    }
  }
  const p0 = +m.probe(0).toFixed(5)
  const p1 = +m.probe(1).toFixed(5)
  const delta0minus1 = +(p0 - p1).toFixed(5)
  // Unrewarded split-stream behavioral turn test (left/right counterbalanced)
  const pairTurn = []
  for (const flank of [0, 1]) {
    expose(690, 2, 2, false)
    const l = flank ? 1 - first : first
    const t = expose(590, l, 1 - l, false)
    const polarity = flank ? -1 : 1
    pairTurn.push({ left: l, turnTowardFirst: +(t.yaw * polarity).toFixed(5), steerTowardFirst: +(t.steer * polarity).toFixed(5) })
  }
  const meanTurnTowardFirst = +mean(pairTurn.map((x) => x.turnTowardFirst)).toFixed(5)
  const meanSteerTowardFirst = +mean(pairTurn.map((x) => x.steerTowardFirst)).toFixed(5)
  const changed = m.mb.changes().reduce((s, r) => s + r.n, 0)
  assert.ok(w.maxError < 1e-5, `conditioning ${arm}/${first} maxError=${w.maxError}`)
  const row = {
    arm,
    first,
    foodNL: +a.stats.foodNL.toFixed(4),
    rewardDelivered: +rewardDelivered.toFixed(5),
    writes: m.writes,
    changed,
    probe0: p0,
    probe1: p1,
    delta0minus1,
    meanTurnTowardFirst,
    meanSteerTowardFirst,
    pairTurn,
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}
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
  'endocrine/brain.mjs: P1 (1.38*chem + 0.23*tyramine + 0.25*crz + 0.48*peak + 0.35*dopamine - 1.4*tyrR - 1.3*satiety)',
  'endocrine/brain.mjs: rest, grooming, songMotor, mate, ovi scalar fire() gates',
  'habitat/controller.mjs: advance/brake/landing scalar priority composition',
  'unified/rivals.mjs: aggression downstream motor circuit unverified (no scripted attack template used)',
  'habitat/gait.mjs: precomputed 273-state leg gait lookup (42-joint realtime muscles remain standalone)',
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
