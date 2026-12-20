// Adult survival budgets. Critical water loss and heat failure are
// independent of the observer's behavior labels and of the fly's age.
const { min, max, exp, log, log10 } = Math
export const referenceWater = 0.94
export const fatalWater = referenceWater * 0.5
const z = (42.75 - 36.3) / log10(289 / 7)
export function comaSeconds(T) {
  // Two-point interpolation at the ends of the reported static range.
  // Do not extrapolate into the benign-temperature band.
  return T < 36.3 ? Infinity : 60 * 289 * 10 ** ((36.3 - min(T, 42.75)) / z)
}
export function repairPerSecond(T) {
  // Cross-species approximation from D. suzukii. Fraction of a critical
  // injury repaired in 6 h, interpolated between three assay temperatures.
  if (T <= 0 || T >= 34) return 0
  const rate =
    T < 10
      ? (0.17 * T) / 10
      : T < 22
        ? 0.17 + ((0.39 - 0.17) * (T - 10)) / 12
        : T < 30
          ? 0.39 + ((0.05 - 0.39) * (T - 22)) / 8
          : (0.05 * (34 - T)) / 4
  return rate / 21600
}
export function vitalState(quantile = 0.5) {
  if (!(quantile > 0 && quantile < 1)) throw RangeError('热耐受分位数超出范围')
  return {
    neuralHeat: 0,
    systemHeat: 0,
    limit: -Math.log1p(-quantile),
    coma: false,
    capacity: 1,
    cause: null,
    failedAt: null,
  }
}
export function sensitivity(seed, id) {
  // Separate from the sensory random stream. Distribution is a modeling
  // assumption, not genotyping of the single connectome specimen.
  let x = (seed ^ Math.imul(id, 0x9e3779b1)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (((x ^ (x >>> 16)) >>> 0) + 0.5) / 4294967296
}
export function stress(v, sex, T, water, energy, dt, elapsed) {
  if (v.cause) return v.cause
  if (!Number.isFinite(T + water + energy + dt + elapsed) || dt < 0) throw RangeError('非有限的生理状态')
  const work = dt / comaSeconds(T)
  const repair = repairPerSecond(T) * dt
  v.neuralHeat = max(0, v.neuralHeat + work - repair)
  // Mortality after a 38 C exposure is not a measurement of time to
  // neurological collapse. Separate hazard, independent endpoint.
  const dose38 = 3600 / comaSeconds(38)
  const susceptibility = -log(sex === 'F' ? 0.75 : 0.5) / dose38
  v.systemHeat = max(0, v.systemHeat + susceptibility * (work - repair))
  v.coma = v.neuralHeat >= 1
  v.capacity = max(
    0,
    min(1, energy / 0.003, (water - fatalWater) / (0.1 * referenceWater), (1 - v.neuralHeat) / 0.2),
  )
  v.cause = energy <= 0 ? 'energy' : water <= fatalWater ? 'water' : v.systemHeat >= v.limit ? 'heat' : null
  if (v.cause) {
    v.capacity = 0
    v.failedAt = elapsed
    v.coma = false
  }
  return v.cause
}
export const deathLabels = { energy: '能量耗尽', water: '脱水耗竭', heat: '热损伤' }
export function die(w, a, cause) {
  if (!a.alive) return
  a.alive = false
  if (a.vital) {
    a.vital.cause = cause
    a.vital.capacity = 0
    a.vital.failedAt ??= w.t
  }
  a.intake = a.mealRate = a.muscle.song = 0
  a.body.stroke = a.body.frequency = a.body.legWork = a.body.left = a.body.right = 0
  if (a.brain.feeding) a.brain.feeding.batch = null
  a.cord?.stop()
  w.emit('deaths', a, deathLabels[cause])
}
