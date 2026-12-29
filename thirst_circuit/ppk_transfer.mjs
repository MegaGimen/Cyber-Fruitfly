// The shape is estimated from Ppk28 GCaMP6s recordings and a separate
// sensillum recording. Saturation may be optical rather than synaptic.
// Do not turn the recording's calcium tail into continued neural input.
import parameter from './ppk_transfer.json' with { type: 'json' }
import bins from '../dew/bins.json' with { type: 'json' }
const firstMaximum = Math.max(...bins.corrected) / 100
const dose = bins.corrected.reduce((s, x) => s + x, 0)
function fit(halfFrequencyHz) {
  if (!(halfFrequencyHz > 0 && Number.isFinite(halfFrequencyHz))) throw Error('Invalid Ppk28 half-frequency')
  const gain = dose / bins.corrected.reduce((s, x) => s + x / (halfFrequencyHz + x), 0)
  // Electrode rates in the oral graph are expressed relative to 100 Hz.
  return { half: halfFrequencyHz / 100, gain: gain / 100 }
}
const regular = fit(parameter.halfFrequencyHz)
const boundary = fit(parameter.edgeHz)
export function terminalFit(rate, cut) {
  const t = cut.terminalBoundary ? boundary : regular
  // An alternate amplitude constraint independent of behavior. The
  // strongest measured receptor bin is preserved. This changes dose.
  const scale = cut.onsetPpk ? t.half + firstMaximum : t.gain
  return (scale * rate) / (rate + t.half)
}
export function coupleLips(q) {
  q.labellarOutput = new Float64Array(2)
}
export function nerveCurrent(q, side, raw, occupancy, cut) {
  // No extrapolation to the tarsus. The first 2 s of unbroken full
  // labellar contact have the same total dose as the electrical waveform.
  const output = q.labellarOutput
  if (!output) return raw
  let value = raw
  // Retained sensitivity arm. The 200 ms PER contrast failed at equal dose.
  const optical = cut.onsetPpk || cut.ppkOptical || cut.terminalBoundary || cut.sparsePpk
  if (
    optical &&
    raw > 0 &&
    !cut.directPpk &&
    !cut.legacyWaterDrive &&
    !cut.oldWetContacts &&
    !cut.oldCropGate
  ) {
    // Uncertain distinction between reduced frequency within a fiber
    // and recruitment of fewer fibers at lower ligand occupancy.
    value =
      cut.sparsePpk && occupancy > 0 ? occupancy * terminalFit(raw / occupancy, cut) : terminalFit(raw, cut)
  }
  output[side] = value
  return value
}
