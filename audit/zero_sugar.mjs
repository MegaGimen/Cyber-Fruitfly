// Criterion E (zero-sugar integrity): Verify at runtime that zero-sugar
// configuration actually zeroes sweetness and produces zero tarsal sugar input.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

function runVariant(variant, steps = 1000) {
  const cfg = prepare('thirstSolo')
  for (const d of cfg.food) {
    if (!d.water) Object.assign(d, { molarity: 0, sweetness: 0, nutrition: 0 })
  }
  const w = new CandidateRoom(cfg)
  if (variant === 'runtimeZeroSugar') {
    for (const f of w.food) if (!f.pure) f.sweetness = 0
  }
  const a = w.flies[0]
  let firstTarsalSugarMs = null
  let tarsalSugarSteps = 0
  let firstLipSweetMs = null

  for (let j = 0; j < steps; j++) {
    w.step()
    if (Math.max(...a.stimulus.tarsal) > 0) {
      tarsalSugarSteps++
      firstTarsalSugarMs ??= w.ms
    }
    if (a.stimulus.sweet > 0) firstLipSweetMs ??= w.ms
  }
  assert.ok(w.maxError < 1e-5, `zero_sugar ${variant} maxError=${w.maxError}`)
  const dish1 = w.food[1]
  const row = {
    variant,
    runtimeSweetness: dish1.sweetness,
    molarity: dish1.molarity ?? null,
    sucroseMM: dish1.sucroseMM ?? null,
    firstTarsalSugarMs,
    tarsalSugarSteps,
    firstLipSweetMs,
    foodNL: +a.stats.foodNL.toFixed(6),
    waterNL: +a.stats.waterNL.toFixed(6),
    maxError: w.maxError,
  }
  globalThis.gc?.()
  return row
}

export function runZeroSugar({ steps = 1000, quiet = false } = {}) {
  const cfgZeroSugar = runVariant('cfgZeroSugar', steps)
  const runtimeZeroSugar = runVariant('runtimeZeroSugar', steps)
  const results = { cfgZeroSugar, runtimeZeroSugar }
  const checks = {
    cfgZeroSugarActual: cfgZeroSugar.runtimeSweetness === 0 && cfgZeroSugar.tarsalSugarSteps === 0,
    runtimeZeroSugarSilent:
      runtimeZeroSugar.runtimeSweetness === 0 && runtimeZeroSugar.tarsalSugarSteps === 0,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[zero_sugar]', JSON.stringify(cfgZeroSugar))
    console.log('[zero_sugar]', JSON.stringify(runtimeZeroSugar))
    console.log('[zero_sugar] checks:', JSON.stringify(checks))
  }
  return { results, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runZeroSugar()
  if (!out.allPassed) process.exitCode = 1
}
