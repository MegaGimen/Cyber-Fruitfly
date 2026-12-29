// Only the recent physical exposure and a dry interval can change the
// response of a receptor here. The first trace uses the measured 200 ms
// bins. For interrupted traces retain the two independently fitted pools.
import record from './tarsal_water.json' with { type: 'json' }
import fit from './water_tail.json' with { type: 'json' }
const { exp, max } = Math
const sum = (xs) => xs.reduce((s, x) => s + x, 0)
export const footHz = sum(record.controlHz.map((x, i) => x * record.n[i])) / sum(record.n)
const n = record.windowSeconds / fit.binSeconds
const scale = footHz / (sum(fit.observationsHz.slice(0, n)) / n)
const { model } = fit.models[fit.chosen]
const [{ tau: fast, A: fa }, { tau: slow, A: sa }] = model.terms
const floor =
  (model.floor * fit.observationsHz.at(-1)) /
  100 /
  (model.floor + fa * exp(-fit.endSeconds / fast) + sa * exp(-fit.endSeconds / slow))
const clear = Math.log(20) / record.protocolSeparationS
// Ratio of the two transient contributions integrated over one full bin.
// Stable for long contacts because the faster exponential is evaluated
// relative to the slower one, not by subtracting two underflows.
const factor =
  (fa * fast * -Math.expm1(-fit.binSeconds / fast)) / (sa * slow * -Math.expm1(-fit.binSeconds / slow))
const diff = 1 / fast - 1 / slow
const ratio = fit.observationsHz.map((_, k) => factor * exp(-k * fit.binSeconds * diff))
export function recurrentWater(q) {
  q.wetFast ??= new Float64Array(4).fill(1)
  q.wetSlow ??= new Float64Array(4).fill(1)
}
const historical = (cut) =>
  cut.oldCropGate || cut.oldWetContacts || cut.legacyWaterDrive || cut.wetSlowRecovery
export function dryInterval(q, j, dt, cut) {
  if (!q.wetFast) return
  const time = q.wetTotalMs[j] * 0.001
  const a = q.wetFast[j],
    b = q.wetSlow[j]
  if (!time && a === 1 && b === 1) return
  if (historical(cut) || cut.immediateWaterRecovery) {
    q.wetFast[j] = q.wetSlow[j] = 1
    return
  }
  const tau = cut.wetReverseKinetics
  const r = clear * (cut.wetTwoMinute ? 0.5 : 1)
  // At the falling edge convert the elapsed exposure to residual
  // availability once. The existing exposure clock is reset by the caller.
  const x = time ? a * exp(-time / fast) : a
  const y = time ? b * exp(-time / slow) : b
  q.wetFast[j] = 1 - (1 - x) * exp(-dt * (tau ? 1 / fast : r))
  q.wetSlow[j] = 1 - (1 - y) * exp(-dt * (tau ? 1 / slow : r))
}
export function contactResponse(q, j, r, centerMs, cut) {
  if (!q.wetFast || historical(cut)) return r
  const multiplier = j < 2 && !cut.sameWaterScale ? scale : 1
  if (
    cut.immediateWaterRecovery ||
    cut.waterRaw ||
    cut.waterRelative ||
    cut.waterConstant ||
    (q.wetFast[j] === 1 && q.wetSlow[j] === 1)
  )
    return multiplier * r
  const k = Math.floor(centerMs / (1000 * fit.binSeconds))
  const h = k < ratio.length ? ratio[k] : factor * exp(-centerMs * 0.001 * diff)
  const available = (h * q.wetFast[j] + q.wetSlow[j]) / (h + 1)
  // The non-adapting component is always present during contact. For an
  // alternative curve tending to zero, never add current to the control.
  const base = cut.waterTail && cut.waterTail !== fit.chosen ? 0 : floor
  return multiplier * (r - max(0, r - base) * (1 - available))
}
