// Automated P0 regression check for survival layout conversion, environment,
// scheduled events, conservation, and all 51 observatory presets (80 dishes).
// Fails on the old Phase 8 (1609d41) code where Community double-wrapped target().
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scene } from '../survival3/layout.mjs'
import { prepare, presets } from '../integrated/scenes.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'

const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol

export function runSurvivalConditionsAudit({ quiet = false } = {}) {
  const modeRows = []
  const issues = []

  // 1. Check scene(1, 1, mode) across construction and step 1 for all 4 modes
  for (const mode of ['normal', 'noFood', 'noWater', 'sweetOnly']) {
    const cfg = scene(1, 1, mode)
    const before = cfg.food.map((f) => ({
      amount: f.amount,
      pure: f.pure,
      nutrition: f.nutrition,
      waterFraction: f.waterFraction,
      sweetness: f.sweetness,
    }))
    const intendedEnv = { temperature: cfg.env.temperature, humidity: cfg.env.humidity }
    const intendedEvents = cfg.events.length
    const w = new CandidateRoom(cfg)
    const afterConstruct = w.food.map((f) => ({
      amount: f.amount,
      pure: f.pure,
      nutrition: f.nutrition,
      waterFraction: f.waterFraction,
      sweetness: f.sweetness,
      sucroseMM: f.sucroseMM,
      aqueous: f.aqueous,
    }))
    w.step()
    const afterStep1 = w.food.map((f) => ({
      amount: f.amount,
      pure: f.pure,
      nutrition: f.nutrition,
      waterFraction: f.waterFraction,
      sweetness: f.sweetness,
      sucroseMM: f.sucroseMM,
      aqueous: f.aqueous,
    }))

    // Verify exact dish properties before, after construction, and after step 1
    for (let i = 0; i < before.length; i++) {
      const b = before[i]
      for (const [phase, arr] of [['construct', afterConstruct], ['step1', afterStep1]]) {
        const a = arr[i]
        for (const k of ['amount', 'nutrition', 'waterFraction', 'sweetness']) {
          if (!close(b[k], a[k], 1e-6)) issues.push(`${mode}[${i}].${k}@${phase}: expected=${b[k]} got=${a[k]}`)
        }
        if (b.pure !== a.pure) issues.push(`${mode}[${i}].pure@${phase}: expected=${b.pure} got=${a.pure}`)
        const expectedMM = b.pure ? 0 : 1000
        if (a.sucroseMM !== expectedMM) issues.push(`${mode}[${i}].sucroseMM@${phase}: expected=${expectedMM} got=${a.sucroseMM}`)
      }
    }
    if (!close(w.env.temperature, intendedEnv.temperature, 1e-6)) {
      issues.push(`${mode}.env.temperature: expected=${intendedEnv.temperature} got=${w.env.temperature}`)
    }
    if (!close(w.env.humidity, intendedEnv.humidity, 1e-6)) {
      issues.push(`${mode}.env.humidity: expected=${intendedEnv.humidity} got=${w.env.humidity}`)
    }
    if ((w.cfg.events?.length ?? 0) !== intendedEvents) {
      issues.push(`${mode}.cfg.events.length: expected=${intendedEvents} got=${w.cfg.events?.length ?? null}`)
    }
    if (!(w.maxError < 1e-6)) issues.push(`${mode}.maxError=${w.maxError}`)

    modeRows.push({
      mode,
      intendedEnv,
      actualEnv: { temperature: w.env.temperature, humidity: w.env.humidity },
      intendedEvents,
      actualEvents: w.cfg.events?.length ?? null,
      amounts: afterStep1.map((f) => f.amount),
      pure: afterStep1.map((f) => f.pure),
      sucroseMM: afterStep1.map((f) => f.sucroseMM),
      sweetness: afterStep1.map((f) => f.sweetness),
      nutrition: afterStep1.map((f) => +f.nutrition.toFixed(6)),
      waterFraction: afterStep1.map((f) => +f.waterFraction.toFixed(6)),
      maxError: w.maxError,
    })
    globalThis.gc?.()
  }

  // Exact expected dish amounts at t=0 for normal/noFood/noWater
  const byMode = Object.fromEntries(modeRows.map((r) => [r.mode, r]))
  assert.deepEqual(byMode.normal.amounts, [2.2, 15, 20])
  assert.deepEqual(byMode.noFood.amounts, [0, 0, 20])
  assert.deepEqual(byMode.noWater.amounts, [2.2, 15, 0])
  assert.ok(byMode.sweetOnly.nutrition.every((v) => v === 0))

  // 2. Verify all 8 scheduled events fire at exact time, on exact target, ONCE only
  //    (Explicitly labeled as event-boundary short tests, distinct from continuous survival runs!)
  const eventChecks = []
  const baseCfg = scene(1, 1, 'normal')
  for (let ei = 0; ei < baseCfg.events.length; ei++) {
    const ev = baseCfg.events[ei]
    const w = new CandidateRoom({ ...structuredClone(baseCfg), initialMs: ev.at * 1000 - 20 })
    // Skip already-past events to isolate this boundary check cleanly
    w.nextEvent = ei
    const a = w.flies[0]
    const preFood = w.food.map((f) => ({ x: f.x, y: f.y, amount: f.amount, removed: f.removed ?? 0 }))
    const preDust = a.clean ? [...a.clean.exposure] : null
    // Step 1: 10 ms before event -> must NOT have fired
    w.step()
    const firedBefore = w.firedScheduledEvents.length
    // Step 2: exactly at event.at * 1000 -> MUST fire once
    w.step()
    const firedAt = w.firedScheduledEvents.length
    // Step 3: 10 ms after event -> must NOT fire again
    w.step()
    const firedAfter = w.firedScheduledEvents.length

    let effectOk = false
    if (ev.type === 'dust') {
      const postDust = a.clean ? [...a.clean.exposure] : null
      effectOk = Boolean(postDust && postDust.some((v, k) => v > preDust[k]))
    } else if (ev.type === 'shadow') {
      effectOk = Boolean(w.threat && close(w.threat.x, ev.x) && close(w.threat.y, ev.y))
    } else if (ev.type === 'move') {
      const f = w.food[ev.index]
      effectOk = close(f.x, ev.x) && close(f.y, ev.y) && (preFood[ev.index].x !== f.x || preFood[ev.index].y !== f.y)
    } else if (ev.type === 'remove') {
      const f = w.food[ev.index]
      effectOk = f.amount === 0 && close(f.removed, preFood[ev.index].removed + preFood[ev.index].amount) && w.maxError < 1e-6
    }

    const ok = firedBefore === 0 && firedAt === 1 && firedAfter === 1 && effectOk && w.maxError < 1e-6
    if (!ok) issues.push(`event[${ei}] ${ev.type}@${ev.at}s failed: before=${firedBefore} at=${firedAt} after=${firedAfter} effectOk=${effectOk}`)
    eventChecks.push({
      scope: 'event_boundary_short_test',
      index: ei,
      type: ev.type,
      atSec: ev.at,
      firedBefore,
      firedAt,
      firedAfter,
      effectOk,
      maxError: w.maxError,
      ok,
    })
    globalThis.gc?.()
  }

  // 3. Re-verify all 51 observatory presets / 80 dishes (ports audit-1609d41/scenes.mjs)
  const presetErrors = []
  let totalDishes = 0
  let pureWaterDishes = 0
  for (const [key] of presets) {
    const cfg = prepare(key)
    const w = new CandidateRoom(cfg)
    ;(cfg.food ?? []).forEach((s, i) => {
      const f = w.food[i]
      totalDishes++
      if (f.pure) pureWaterDishes++
      const expMM = s.water ? 0 : Math.round((s.molarity ?? 0.7) * 1000)
      if (f.pure !== (s.water ?? false) || f.amount !== (s.units ?? 15) || f.sucroseMM !== expMM) {
        presetErrors.push({ key, i, expected: { pure: !!s.water, amount: s.units ?? 15, sucroseMM: expMM }, got: { pure: f.pure, amount: f.amount, sucroseMM: f.sucroseMM } })
      }
    })
    globalThis.gc?.()
  }
  if (presetErrors.length) issues.push(`presetErrors=${presetErrors.length}`)

  const checks = {
    survivalModesMatchIntended: modeRows.length === 4 && issues.filter((x) => !x.startsWith('event[') && !x.startsWith('preset')).length === 0,
    all8ScheduledEventsFireOnce: eventChecks.length === 8 && eventChecks.every((e) => e.ok),
    all51Presets80DishesOk: presetErrors.length === 0 && totalDishes === 80 && pureWaterDishes === 28,
    additionalDebrisPresets: presets.length === 54 && ['dustHead','dustBack','dustMixed'].every(key =>
      prepare(key).events.some(ev => ev.type === 'dust' && ev.at === 0.5)),
  }
  const allPassed = Object.values(checks).every(Boolean) && issues.length === 0
  if (!quiet) {
    console.log('[survival_conditions] modes:', JSON.stringify(modeRows.map((r) => ({ mode: r.mode, amounts: r.amounts, pure: r.pure, sucroseMM: r.sucroseMM, env: r.actualEnv, events: r.actualEvents }))))
    console.log('[survival_conditions] events:', JSON.stringify(eventChecks.map((e) => `${e.index}:${e.type}@${e.atSec}s=${e.ok}`)))
    console.log('[survival_conditions] presets:', JSON.stringify({ presets: presets.length, totalDishes, pureWaterDishes, errors: presetErrors.length }))
    console.log('[survival_conditions] checks:', JSON.stringify(checks), 'issues:', issues)
  }
  return { modeRows, eventChecks, presetsSummary: { presets: presets.length, totalDishes, pureWaterDishes, errors: presetErrors }, checks, issues, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIdx = process.argv.indexOf('--out')
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    gitDirty = execSync('git status --porcelain thirst_circuit/ unified/ observe/community/ audit/ package.json', { encoding: 'utf8' }).trim().length > 0
  } catch {}
  const res = runSurvivalConditionsAudit()
  const report = { gitHead, gitDirty, timestamp: new Date().toISOString(), ...res }
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
    console.log('WROTE:', outPath)
  }
  if (!res.allPassed) process.exitCode = 1
}
