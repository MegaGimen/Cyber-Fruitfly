// A physical split downstream of the oral pump. No sensory or motor
// decision is made here. Amounts refer to dietary material only. q.crop
// can additionally contain a mechanical inflation in isolated experiments.
import { mealNL } from '../endocrine/hydration.mjs'
import { assimilate } from '../endocrine/reserves.mjs'

const { abs, expm1, max, min } = Math
// Drosophila melanogaster males, sugars pooled, Fig. 3, PLoS ONE
// doi:10.1371/journal.pone.0174172. These are *counts*, not nL/min.
export const fillNL = [0, 63, 125, 188, 250]
export const contractions = [9, 29.33, 18, 16.91, 12.75]
export function frequency(nl) {
  if (nl <= 0) return contractions[0]
  for (let k = 1; k < fillNL.length; k++) {
    if (nl <= fillNL[k]) {
      const x = (nl - fillNL[k - 1]) / (fillNL[k] - fillNL[k - 1])
      return contractions[k - 1] + x * (contractions[k] - contractions[k - 1])
    }
  }
  return contractions.at(-1)
}
// Two parallel conductances, preserving the old total (.17+.83*entry).
// Their physical interpretation and ratio are uncertain. Compare either
// outlet alone and a constant P5 reference. No dependence on diet or need.
export function split(duct, cut) {
  if (cut.directOnly) return 0
  if (cut.cropOnly) return 1
  const open = 0.83 * max(0, min(1, duct))
  return open / (0.17 + open)
}

export function newTract() {
  return {
    takenNL: 0,
    takenWaterNL: 0,
    takenNMol: 0,
    oralNMol: 0,
    ingestedNMol: 0,
    directNL: 0,
    enteredNL: 0,
    emptiedNL: 0,
    cropNL: 0,
    cropWaterNL: 0,
    cropProtein: 0,
    cropEnergy: 0,
    cropNMol: 0,
    intestineNMol: 0,
    absorbedNMol: 0,
    lastEntry: 0,
    p5Rate: contractions[0],
    contractions: 0,
    passedWaterNL: 0,
    passedEnergy: 0,
    passedProtein: 0,
    peakNL: 0,
    maxError: 0,
  }
}
// nL times mol/litre gives nmol. An unidentified non-caloric sweetener
// is not sucrose. The pre-existing luminal taste signal remains separate.
export function sample(t, f, nl) {
  const molarity = f.molarity ?? (f.sucroseMM ?? 0) / 1000
  const nmol = f.nutrition > 0 ? nl * molarity : 0
  t.takenNL += nl
  t.takenWaterNL += nl * (f.waterFraction ?? 1)
  t.takenNMol += nmol
  t.oralNMol += nmol
}

// Only material that has actually left the mouth is eligible. Branch
// conductances see the same mixture and the same driving pressure.
export function deposit(t, ratio, nl, water, protein, energy, mouthFraction) {
  const nmol = t.oralNMol * mouthFraction
  t.oralNMol -= nmol
  t.ingestedNMol += nmol
  const entered = nl * ratio
  t.lastEntry = ratio
  t.directNL += nl - entered
  t.enteredNL += entered
  t.cropNL += entered
  t.peakNL = max(t.peakNL, t.cropNL)
  t.cropWaterNL += water * ratio
  t.cropEnergy += energy * ratio
  t.cropProtein += protein * ratio
  t.cropNMol += nmol * ratio
  t.intestineNMol += nmol * (1 - ratio)
  t.passedWaterNL += water * (1 - ratio)
  t.passedEnergy += energy * (1 - ratio)
  t.passedProtein += protein * (1 - ratio)
}

// P5 modulates the inherited fractional emptying time (139 s at the
// 125 nL reference, per thermal time). Neither the volume per contraction
// nor this time constant was measured by the frequency experiment.
export function passage(q, t, tempo, dt, cut) {
  const rate = (t.p5Rate = cut.constantP5 ? contractions[2] : frequency(q.crop * mealNL))
  const clock = tempo * dt
  t.contractions += (rate * clock) / 60
  const f = cut.holdCrop ? 0 : -expm1((-clock * rate) / (139 * contractions[2]))
  const nl = t.cropNL * f,
    water = t.cropWaterNL * f,
    protein = t.cropProtein * f
  const energy = t.cropEnergy * f,
    nmol = t.cropNMol * f
  t.emptiedNL += nl
  t.passedWaterNL += water
  t.passedEnergy += energy
  t.passedProtein += protein
  t.intestineNMol += nmol
  t.cropNL -= nl
  t.cropWaterNL -= water
  t.cropEnergy -= energy
  t.cropProtein -= protein
  t.cropNMol -= nmol
  q.crop -= q.crop * f
}

// Keep the original calorimetry, vapour exposure and osmolality step,
// including body water losses. The legacy ledger exposes the sum of all
// unabsorbed water. Present only its intestinal subset to waterStep().
export function partitionHeat(thermal) {
  return function exchange(a, env, cut, dt, food) {
    const q = a.digest,
      t = q.cavity?.tract
    if (!t) return thermal(a, env, cut, dt, food)
    passage(q, t, a.thermal.tempo, dt, cut)
    const w = a.thermal.fluid
    const held = t.cropWaterNL
    if (held > w.gut + 1e-7) throw Error('Crop water exceeds unabsorbed water')
    const total = w.gut
    w.gut = max(0, total - held)
    const before = w.gut
    try {
      return thermal(a, env, cut, dt, food)
    } finally {
      // Never add an already rounded-off residual to the body.
      w.gut = total - (before - w.gut)
    }
  }
}

// Energy, sucrose equivalents and dietary protein can enter the body
// only from the intestine. The legacy energy clock is retained here to
// keep uptake and the P5 clock independently testable.
export function nourish(a, dt, fraction) {
  const q = a.digest,
    t = q.cavity.tract,
    r = a.reserves
  const energy = max(0, q.stored - t.cropEnergy) * fraction
  const available = max(0, r.proteinGut - t.cropProtein)
  const part = r.proteinGut > 0 ? fraction * (available / r.proteinGut) : 0
  const nmol = t.intestineNMol * fraction
  t.intestineNMol -= nmol
  t.absorbedNMol += nmol
  q.stored -= energy
  assimilate(a, energy, part, dt)
  a.protein = r.proteinGut
  return energy
}

// Independent identities supplement the existing per-room budgets.
// Diagnostic maxima and cumulative flows are never consumed by neurons.
export function checkTract(a) {
  const q = a.digest,
    t = q.cavity?.tract
  if (!t) return 0
  const d = a.thermal.fluid,
    r = a.reserves
  const err = max(
    abs(t.takenNL - q.volume * mealNL - t.directNL - t.enteredNL),
    abs(t.takenWaterNL - q.waterNL - d.swallowed),
    abs(t.enteredNL - t.cropNL - t.emptiedNL),
    abs(t.directNL + t.enteredNL - q.cavity.totalTransferredNL),
    abs(t.takenNMol - t.oralNMol - t.ingestedNMol),
    abs(t.ingestedNMol - t.cropNMol - t.intestineNMol - t.absorbedNMol),
    abs(d.swallowed - t.cropWaterNL - t.passedWaterNL),
    abs(d.gut + d.absorbed - d.swallowed),
    abs(d.ingestedEnergy - t.cropEnergy - t.passedEnergy),
    abs(r.proteinIn - t.cropProtein - t.passedProtein),
    t.cropWaterNL - t.cropNL,
    t.cropWaterNL - d.gut,
    t.cropEnergy - q.stored,
    t.cropProtein - r.proteinGut,
    t.cropNL - q.crop * mealNL,
    t.cropNL - q.cavity.storageNL,
    -t.cropWaterNL,
    -t.intestineNMol,
    -t.oralNMol,
    -t.cropNL,
    -t.cropEnergy,
    -t.cropProtein,
  )
  t.maxError = max(t.maxError, err)
  if (!(t.maxError < 1e-5)) throw Error('Compartment balance ' + t.maxError)
  return err
}
