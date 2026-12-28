// Criterion C: Active bypass-leakage test with hit counters, step-varying
// adversarial poisoning of retired variables, UPSTREAM positive leak control
// (before downstream consumption!), and full-state per-step SHA-256 hash covering
// sensory inputs, neural states, motor commands, kinematics, and intake
// (matching ACCEPTANCE.md line 72; excluding only the directly perturbed variable
// inside the positive-control comparison).
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

function poisonValue(step, salt) {
  const x = Math.sin(step * 12.9898 + salt * 78.233) * 43758.5453
  const frac = x - Math.floor(x)
  if (step % 3 === 0) return 0.9999
  if (step % 3 === 1) return -0.9999
  return +(frac * 4 - 2).toFixed(6)
}

function runSceneMode(scene, steps, mode) {
  const w = new CandidateRoom(prepare(scene))
  const a = w.flies[0]
  const b = a.brain
  const env = b.environment
  const c = a.thirstCandidate.circuit
  const hash = createHash('sha256')
  const hitCounts = {
    rawMN9: 0,
    initialTaste: 0,
    spikeDrive: 0,
    janu: 0,
    sugarTurn: 0,
    moistureContrast: 0,
    waterInput: 0,
    positiveControl: 0,
    oldTurn: 0,
  }

  if (mode === 'positiveControl') {
    if (scene === 'pool') {
      const origOral = b.oral.bind(b)
      b.oral = (s, stretch, cut) => {
        origOral(s, stretch, cut)
        b.mouth.pump = Math.min(1, b.mouth.pump + 0.02)
        b.mouth.hinge = Math.min(1, b.mouth.hinge + 0.02)
        hitCounts.positiveControl++
      }
    } else {
      // Inject immediately upstream of the actual neural readout. The
      // injected scalar is deliberately absent from the downstream digest.
      const recruit=b.wings.recruit
      b.wings.recruit=(...args)=>{
        c.dna02Turn=Math.max(-1,Math.min(1,c.dna02Turn+(c.dna02Turn>0?-.02:.02)))
        hitCounts.positiveControl++
        return recruit(...args)
      }
    }
  }

  // The exact previous perturbation remains a separate challenge. This
  // field no longer feeds the muscle, so accept it only as an inert copy.
  if (mode==='legacyTurn'){
    const origSense=env.sense.bind(env)
    env.sense=(s,cut)=>{
      const res=origSense(s,cut)
      env.turn = Math.max(-1, Math.min(1, env.turn + 0.02))
      hitCounts.oldTurn++
      return res
    }
  }
  for (let t = 0; t < steps; t++) {
    if (mode === 'poisoned') {
      b.rawMN9 = poisonValue(t, 1)
      hitCounts.rawMN9++
      if (a.integration) {
        a.integration.initialTaste = poisonValue(t, 2)
        hitCounts.initialTaste++
        a.integration.spikeDrive = poisonValue(t, 3)
        hitCounts.spikeDrive++
      }
      env.janu = poisonValue(t, 4)
      hitCounts.janu++
      env.sugarTurn = poisonValue(t, 7)
      hitCounts.sugarTurn++
      if (env.moisture) {
        env.moisture.contrast = poisonValue(t, 5)
        hitCounts.moistureContrast++
      }
      if (b.water?.input) {
        b.water.input.fill(poisonValue(t, 6))
        hitCounts.waterInput++
      }
    }

    w.step()

    // Full-state downstream observables: sensory inputs, unified circuit neural
    // outputs, motor commands, kinematics, and intake.
    // Excludes ONLY the variables directly written by positiveControl (b.mouth.pump/hinge, c.dna02Turn, env.turn).
    const st = a.stimulus
    const u = a.drive
    hash.update(
      JSON.stringify([
        st?.sweet ?? 0,
        st?.waterFoot ?? 0,
        st?.waterLips?.[0] ?? 0,
        st?.waterLips?.[1] ?? 0,
        st?.humidity?.[0] ?? 0,
        st?.humidity?.[1] ?? 0,
        c.mn9,
        c.mn4,
        c.labL,
        c.labR,
        c.dna02[0],
        c.dna02[1],
        c.dna03[0],
        c.dna03[1],
        u?.gait ?? 0,
        u?.left ?? 0,
        u?.right ?? 0,
        b.mouth.open,
        b.steer,
        a.proboscis,
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
      ]),
    )
  }

  assert.ok(w.maxError < 1e-5, `bypass ${scene}/${mode} maxError=${w.maxError}`)
  const out = {
    scene,
    mode,
    steps,
    hitCounts,
    waterNL: +a.stats.waterNL.toFixed(6),
    foodNL: +a.stats.foodNL.toFixed(6),
    endX: +a.x.toFixed(5),
    endY: +a.y.toFixed(5),
    hash: hash.digest('hex'),
  }
  globalThis.gc?.()
  return out
}

export function runBypass({ quiet = false } = {}) {
  const specs = [
    { scene: 'pool', steps: 500 },
    { scene: 'thirstSolo', steps: 1000 },
  ]
  const results = {}
  const checks = {}
  for (const { scene, steps } of specs) {
    const clean = runSceneMode(scene, steps, 'clean')
    const poisoned = runSceneMode(scene, steps, 'poisoned')
    const positiveControl = runSceneMode(scene, steps, 'positiveControl')
    results[scene] = { clean, poisoned, positiveControl }
    if (scene==='thirstSolo') {
      const legacy=runSceneMode(scene,steps,'legacyTurn')
      results[scene].legacyTurn=legacy
      checks.legacySteeringIsolated=legacy.hitCounts.oldTurn===steps&&legacy.hash===clean.hash
    }

    const hitsOk =
      poisoned.hitCounts.rawMN9 === steps &&
      poisoned.hitCounts.janu === steps &&
      poisoned.hitCounts.sugarTurn === steps &&
      poisoned.hitCounts.initialTaste === steps &&
      poisoned.hitCounts.spikeDrive === steps
    checks[`${scene}_poisonHitsExecuted`] = hitsOk
    checks[`${scene}_noLeakBitExact`] = poisoned.hash === clean.hash
    checks[`${scene}_positiveControlDetected`] =
      positiveControl.hitCounts.positiveControl > 0 && positiveControl.hash !== clean.hash

    if (!quiet) {
      console.log(
        `[bypass] ${scene.padEnd(11)} hits=${poisoned.hitCounts.rawMN9}/${steps} leakFree=${poisoned.hash === clean.hash} posCtrl=${positiveControl.hash !== clean.hash}(n=${positiveControl.hitCounts.positiveControl}) clean=${clean.hash.slice(0, 12)}`,
      )
    }
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) console.log('[bypass] checks:', JSON.stringify(checks))
  return { results, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runBypass()
  if (!out.allPassed) process.exitCode = 1
}
