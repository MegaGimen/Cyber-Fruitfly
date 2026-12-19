// Endpoint-constrained experimental model. See essay.md, 水与糖.
// One normalized liquid unit represents a reference meal, not a measured crop capacity.
export const mealNL = 150
export const pumpVolume = 1 / (17 * 6)
const clamp = (x) => Math.min(1, Math.max(0, x))
export function hydration(h, initial) {
  if (!Number.isFinite(initial) || initial < 0 || initial > 1) throw RangeError('储水比例越界')
  h.water = initial
  h.fluid = {
    gut: 0,
    swallowed: 0,
    evaporated: 0,
    overflow: 0,
    ingestedEnergy: 0,
    unstoredEnergy: 0,
    spentEnergy: 0,
    absorbed: 0,
    pure: 0,
  }
}
export function waterStep(h, lossMgPerSec, dt) {
  const w = h.fluid
  const capacity = h.waterCapacity * 1000 // nL, density approximated by 1 mg/µL
  // Assume 95% equilibration by 5 min. No scheduled reset.
  const absorbed = w.gut * -Math.expm1((Math.log(0.05) * dt) / 300)
  w.gut -= absorbed
  w.absorbed += absorbed
  const lost = Math.min(h.water * capacity + absorbed, lossMgPerSec * dt * 1000)
  w.evaporated += lost
  const total = h.water * capacity + absorbed - lost
  w.overflow += Math.max(0, total - capacity)
  h.water = clamp(total / capacity)
}
// Relative osmolality proxy. Calibrate against dry vs humid at 25°C,
// 7 h, RH 10 vs 90%, using the male resting loss model (no wind).
export function osmo(h) {
  const reference = (0.8 * 420 * 0.8 * (3168 / 4245)) / 650
  return (55 * (0.94 - h.water)) / reference
}
export function internalState(h, akh, cut) {
  const delta = osmo(h)
  const dry = clamp(delta / 55)
  // Two inputs to ISN. Gain and tonic activity are hypotheses.
  const isn = cut.ISN ? 0 : clamp(((cut.AKHR ? 0 : akh) + (cut.Nan ? 0 : 1 - dry)) / 2)
  return { delta, dry, isn }
}
