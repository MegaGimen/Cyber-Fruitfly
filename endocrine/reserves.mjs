// Closed model budget. Units are fractions of the existing 4.1 J reserve,
// except protein (normalized dietary units). Fractions and kinetic gains
// are estimates, not concentrations or measured individual parameters.
const { min, max } = Math
export function reserves(a) {
  return (a.reserves ??= {
    sugar: 0.05 * a.e,
    glycogen: 0.25 * a.e,
    lipid: 0.7 * a.e,
    proteinIn: 0,
    proteinGut: 0,
    amino: 0,
    basal: 0,
    walking: 0,
    stroke: 0,
    eggs: 0,
    lipidUsed: 0,
    glycogenUsed: 0,
    glucoseUsed: 0,
  })
}
export function assimilate(a, absorbed, fraction, dt) {
  const r = reserves(a),
    fluid = a.thermal.fluid
  const retained = min(absorbed, max(0, 1 - a.e))
  r.sugar += retained
  a.e += retained
  fluid.unstoredEnergy += absorbed - retained
  // The same passage event transports ingested amino acids. Retained
  // protein is not counted again as energy.
  const protein = r.proteinGut * fraction
  r.proteinGut -= protein
  r.amino += protein
  // Insulin-dependent buffering, with excess carbohydrate sent to
  // glycogen then TAG. Net chemical energy, no extra energy on storage.
  const storage = max(0, r.sugar - 0.05) * -Math.expm1((-a.h.insulin * dt) / 139)
  const gly = min(storage, max(0, 0.25 - r.glycogen))
  r.sugar -= storage
  r.glycogen += gly
  r.lipid += storage - gly
}
export function spend(a, request, dt, egg = false) {
  const r = reserves(a),
    h = a.thermal
  const cost = min(request, a.e)
  // AKH facilitates mobilization of fat; residual lipolysis remains.
  // Glycogen mobilization is independent of AKH. Estimate a roughly
  // 95% decline by 24 h without replenishment under sustained demand.
  const fatShare = 0.55 + 0.25 * a.h.akh
  const lipid = min(r.lipid, cost * fatShare)
  const gly = min(r.glycogen, cost - lipid, r.glycogen * -Math.expm1((-3 * dt) / 86400))
  // Limit oxidation of circulating sugar as concentration falls. Remaining
  // demand draws first on glycogen and then on residual lipid. No clock switch.
  const demand = max(0, cost - lipid - gly)
  const spare = demand * (1 - min(1, (r.sugar / 0.02) ** 2))
  const extraGly = min(r.glycogen - gly, spare)
  const extraFat = min(r.lipid - lipid, spare - extraGly)
  const glucose = min(r.sugar, max(0, demand - extraGly - extraFat))
  r.glycogen -= gly + extraGly
  r.lipid -= lipid + extraFat
  r.sugar -= glucose
  r.lipidUsed += lipid + extraFat
  r.glycogenUsed += gly + extraGly
  r.glucoseUsed += glucose
  a.e = max(0, a.e - cost)
  if (egg) r.eggs += cost
  else {
    const base = min(cost, ((h.basal ?? 0) * dt) / 4.1)
    const walk = min(cost - base, ((h.walking ?? 0) * dt) / 4.1)
    r.basal += base
    r.walking += walk
    r.stroke += cost - base - walk
    h.fluid.spentEnergy += cost
  }
}
