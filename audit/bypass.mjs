// Criterion C: Active bypass-leakage test with hit counters, step-varying
// adversarial poisoning of retired variables, positive leak control,
// and full-frame SHA-256 trajectory/neural/motor hashing.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

function poisonValue(step, salt) {
  // Deterministic alternating extreme / opposite / pseudo-random values.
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
  const hash = createHash('sha256')
  const hitCounts = {
    rawMN9: 0,
    initialTaste: 0,
    spikeDrive: 0,
    janu: 0,
    moistureContrast: 0,
    waterInput: 0,
    positiveControl: 0,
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
      if (env.moisture) {
        env.moisture.contrast = poisonValue(t, 5)
        hitCounts.moistureContrast++
      }
      if (b.water?.input) {
        const pv = poisonValue(t, 6)
        b.water.input.fill(pv)
        hitCounts.waterInput++
      }
    }

    w.step()

    if (mode === 'positiveControl') {
      if (scene === 'pool') {
        a.thirstCandidate.oral.mn9 += 1e-4
      } else {
        a.thirstCandidate.hygro.turn += 1e-4
      }
      hitCounts.positiveControl++
    }

    hash.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
        a.stimulus.sweet,
        Math.max(...a.stimulus.tarsal),
        a.stimulus.waterFoot,
        Math.max(...a.stimulus.waterLips),
        a.thirstCandidate.oral.mn9,
        a.thirstCandidate.hygro.turn,
        a.brain.mouth.pump,
        a.brain.mouth.hinge,
        a.brain.mouth.lab[0],
        a.brain.mouth.lab[1],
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

    const hitsOk =
      poisoned.hitCounts.rawMN9 === steps &&
      poisoned.hitCounts.janu === steps &&
      poisoned.hitCounts.initialTaste === steps &&
      poisoned.hitCounts.spikeDrive === steps
    checks[`${scene}_poisonHitsExecuted`] = hitsOk
    checks[`${scene}_noLeakBitExact`] = poisoned.hash === clean.hash
    checks[`${scene}_positiveControlDetected`] = positiveControl.hash !== clean.hash

    if (!quiet) {
      console.log(
        `[bypass] ${scene.padEnd(11)} hits=${poisoned.hitCounts.rawMN9}/${steps} leakFree=${poisoned.hash === clean.hash} posCtrl=${positiveControl.hash !== clean.hash} clean=${clean.hash.slice(0, 12)}`,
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
