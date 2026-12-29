// Beyond the recorded interval this is a receptor-kinetics hypothesis.
// Chosen only by out-of-time predictions within the 2 s experiment.
import calibration from './water_tail.json' with { type: 'json' }
import bins from '../dew/bins.json' with { type: 'json' }
const span = calibration.endSeconds,
  last = bins.corrected.at(-1) / 100
if (
  span * 1000 !== bins.corrected.length * bins.binMs ||
  calibration.observationsHz.some((v, j) => v !== bins.corrected[j])
)
  throw Error('Changing a measured bin requires a new fit')
const curves = Object.create(null)
for (const [name, { model }] of Object.entries(calibration.models)) {
  const f = (s) => {
    let q = model.floor
    for (const t of model.terms) q += t.A * ('tau' in t ? Math.exp(-s / t.tau) : (s + t.shift) ** -t.p)
    return q
  }
  const a = f(span)
  curves[name] = (s) => (last * f(s)) / a
}
export const preferred = calibration.chosen
export function afterRecording(ageMs, key = preferred) {
  if (!(ageMs >= span * 1000) || !curves[key]) throw Error('Water exposure outside continuation domain')
  return curves[key](0.001 * ageMs)
}
export function enableTail(q) {
  q.wetTotalMs ??= new Float64Array(4)
}
export function mode(cut) {
  if (
    cut.oldCropGate ||
    cut.holdWaterTail ||
    cut.legacyWaterDrive ||
    cut.waterRaw ||
    cut.waterConstant ||
    cut.waterRelative
  )
    return 'hold'
  return cut.waterTail ?? preferred
}
