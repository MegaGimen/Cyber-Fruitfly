import { SleepCircuit, daytime } from './sleep.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const H = 3600,
  D = 24 * H
function days(mode, cut = {}, step = 10, initial = 0.14) {
  const c = new SleepCircuit({ pressure: initial }),
    out = []
  for (let d = 0; d < 13; d++) {
    const record = { hours: Array(24).fill(0), quiet: 0, pressureStart: c.pressure, phaseStart: c.phase / H }
    for (let k = 0; k < D; k += step) {
      const shift = mode === 'shift' && d >= 3 ? 6 * H : 0
      const light = mode === 'dark' && d >= 3 ? 0 : daytime(k, shift)
      const paid = mode === 'deprive' && d === 2 && k >= 12 * H && k % 60 < 10
      c.step(step, { light, vibration: paid ? 1 : 0, hunger: mode === 'starve' && d === 3 ? 1 : 0 }, cut)
      assert.ok(c.pressure >= 0 && c.pressure <= 1 && Number.isFinite(c.activity))
      if (c.quiet >= 300) {
        record.hours[Math.floor(k / H)] += step
        record.quiet += step / H
      }
    }
    record.endPhaseHours = c.phase / H
    record.endPressure = c.pressure
    out.push(record)
  }
  return { mode, cut, step, initial, days: out }
}
const runs = []
const sample = (...args) => {
  const row = days(...args)
  runs.push(row)
  return row.days
}
const firstHours = (x, n) => x.hours.slice(0, n).reduce((p, v) => p + v, 0) / H
const avgLag = (row, ref) => {
  const distances = Array.from({ length: 24 }, (_, i) =>
    ref.hours.reduce((sum, v, j) => sum + (v - row.hours[(j + i) % 24]) ** 2, 0),
  )
  return distances.indexOf(Math.min(...distances))
}
const normal = sample('normal'),
  deprived = sample('deprive'),
  shift = sample('shift'),
  dark = sample('dark')
const noLight = sample('shift', { photoreception: true }),
  noClock = sample('normal', { period: true }),
  noRing = sample('deprive', { ringEPG: true })
const noR5 = sample('deprive', { ER5: true }),
  noTouch = sample('deprive', { sleepTouch: true })
const hunger = sample('starve'),
  lk = sample('starve', { LkSleep: true })
const fine = sample('normal', {}, 1)
const earlier = sample('normal', {}, 5, 0.23)
const tests = {
  hours: normal[7].quiet,
  cycles: normal[7].hours.map((x) => x / 3600),
  deprivationLoss: normal[2].quiet - deprived[2].quiet,
  recovery: firstHours(deprived[3], 12) - firstHours(normal[3], 12),
  recoveryTotal: deprived[3].quiet - normal[3].quiet,
  recoveryNoER5: firstHours(noR5[3], 12),
  recoveryNoRing: firstHours(noRing[3], 12),
  recoveryIntact: firstHours(deprived[3], 12),
  noTouchLoss: normal[2].quiet - noTouch[2].quiet,
  shiftAfter5Days: avgLag(shift[7], normal[7]),
  shiftLag: avgLag(shift[12], normal[12]),
  shiftHistory: shift.map((r, i) => avgLag(r, normal[i])),
  noLightLag: avgLag(noLight[7], normal[7]),
  darkLag: avgLag(dark[7], normal[7]),
  shiftOnsetLag: avgLag(shift[3], normal[3]),
  hungerHours: hunger[3].quiet,
  lkCutHours: lk[3].quiet,
  fineHours: fine[7].quiet,
  changedStart: earlier[7].quiet,
}
function arousal(amp, phase, immobilized, disabled) {
  const c = new SleepCircuit()
  for (let t = 0; t < 3 * D + phase * H; t += 10) c.step(10, { light: daytime(t) })
  const pre = { quiet: c.quiet, wake: c.wake, activity: c.activity }
  let latency = null
  for (let k = 0; k < 3000; k++) {
    c.step(0.01, { light: daytime(phase * H), vibration: k < 500 ? amp : 0, disabled })
    if (c.wake > 0.8 && !disabled && !immobilized) latency ??= (k + 1) * 0.01
  }
  return { amp, phase, immobilized, disabled, pre, latency, quiet: c.quiet }
}
const pulses = [
  [0, 18],
  [0.02, 18],
  [1, 18],
  [0.02, 2],
  [1, 2, true],
  [1, 18, false, true],
].map(([a, h, m = false, d = false]) => arousal(a, h, m, d))
console.log(
  tests,
  pulses.map((r) => [r.pre.wake, r.latency, r.quiet]),
)
await writeFile(
  new URL('../results/life/sleep.json', import.meta.url),
  JSON.stringify({ tests, pulses, runs }, null, 2) + '\n',
)
assert.ok(tests.hours > 12 && tests.hours < 22 && tests.deprivationLoss > 8 && tests.recovery > 0)
assert.ok(tests.recoveryIntact > tests.recoveryNoER5 && tests.recoveryIntact > tests.recoveryNoRing)
assert.ok(tests.noTouchLoss === 0 && tests.shiftLag === 6 && tests.noLightLag === 0 && tests.darkLag === 0)
assert.ok(tests.hungerHours < tests.lkCutHours && Math.abs(tests.fineHours - tests.hours) < 0.25)
assert.ok(
  pulses[0].latency === null &&
    pulses[1].latency === null &&
    pulses[2].latency > 0 &&
    pulses[3].latency === 0.01,
)
assert.ok(pulses[4].quiet === 0 && pulses[5].quiet === 0)
