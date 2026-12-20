// Public units °C, kPa, percent, mm/s, kg/m³ and Pa s. MuJoCo conversion
// is confined to Solver.weather. The visual worker receives SI densities.
const { min, max, exp, hypot, tanh, cos, sin, PI } = Math
import { waterStep, osmo } from '../../endocrine/hydration.mjs'
export const standard = {
  temperature: 25,
  humidity: 55,
  pressure: 101.325,
  windX: 0,
  windY: 0,
  gradient: 0,
  gust: 0,
}
export const limits = {
  temperature: [14, 42.75],
  humidity: [10, 100],
  pressure: [65, 110],
  windX: [-300, 300],
  windY: [-300, 300],
  gradient: [-18, 18],
  gust: [0, 150],
}
export function ambient(cfg = {}) {
  const env = {}
  for (const [k, [lo, hi]] of Object.entries(limits)) {
    const value = cfg[k] === undefined ? standard[k] : Number(cfg[k])
    if (!Number.isFinite(value) || value < lo || value > hi) throw RangeError(k + ' 超出范围')
    env[k] = value
  }
  return env
}
export function saturation(t) {
  return 611.21 * exp(((18.678 - t / 234.5) * t) / (257.14 + t))
}
export function air(t, humidity, pressure) {
  const K = t + 273.15,
    p = pressure * 1000,
    water = saturation(t) * humidity * 0.01
  return {
    rho: (p - water) / (287.05 * K) + water / (461.5 * K),
    mu: (1.716e-5 * (K / 273.15) ** 1.5 * 384.15) / (K + 111),
  }
}

const referenceDensity = air(standard.temperature, standard.humidity, standard.pressure).rho
// Dynamic pressure for a matched, unit-amplitude sweep scales as rho*f².
// This is a quasi-steady proxy for loading of the moving cuticle. It has
// no knowledge of weight support, height, target position or actual lift.
export function sweepLoad(rho, frequencyRatio) {
  return (rho / referenceDensity) * frequencyRatio ** 2
}
export function temperatureAt(env, x, y, z = 0) {
  return min(42.75, max(10, env.temperature + 0.5 * env.gradient * tanh(y / 14) * exp(-max(0, z) * 0.035)))
}
export function weather(env, t) {
  const { temperature, humidity, pressure, gust } = env
  const drift = gust * sin(2 * PI * t * 1.4) * cos(2 * PI * t * 0.37)
  return {
    ...env,
    ...air(temperature, humidity, pressure),
    windX: env.windX + 0.35 * drift,
    windY: env.windY + drift,
    windZ: 0,
  }
}

export function thermalBody(a, T) {
  return {
    thorax: T,
    waterCapacity: a.sex === 'F' ? 0.92 : 0.65,
    water: 0.94,
    air: T,
    metabolic: 0,
    tempo: 1,
    wbf: 1,
    ambientL: T,
    ambientR: T,
  }
}

// Lumped body heat balance. Thermal capacitance, effective area, gas-side
// heat transfer and evaporative conductance are approximate, in SI units.
export function humidityAt(env, food, x, y, z) {
  // Same continuous vapour field as at the two antennae. It modifies
  // evaporation only. No liquid can enter the body via this function.
  let humidity = env.humidity
  for (const f of food)
    if (f.amount > 0 && !f.dry) {
      const d = hypot(x - f.x, y - f.y, z)
      humidity += 0.66 * (100 - humidity) * exp(-Math.max(0, d - f.r) / 6)
    }
  return humidity
}
export function heat(a, env, cut = {}, dt=.01, food=null) {
  const h = a.thermal
  const t = temperatureAt(env, a.x, a.y, a.z)
  const speed = hypot(a.body.vx - env.windX, a.body.vy - env.windY, a.vz - env.windZ) * 0.001
  const length = 0.0012,
    Re = (env.rho * speed * length) / env.mu
  const Nu = 2 + 0.6 * Math.sqrt(Re) * 0.71 ** (1 / 3)
  const airK = ((Nu * 0.026) / length) * 5e-6
  const strength = Math.min(1.35, a.body.stroke)
  const contact = a.physical.support || 0
  const rh = food && !cut.bulkHumidity ? humidityAt(env, food, a.x, a.y, a.z + 1.15) : env.humidity
  if(food)h.humidity=rh
  const vapour = max(0, saturation(h.thorax) - saturation(t) * rh * 0.01)
  // Estimated wild-type desiccation rates (Fig. 4A, JEB 247752) in
  // micrograms/minute at 30 °C, treating the desiccant as a dry sink.
  const dryRate = (a.sex === 'F' ? 0.98 : 0.8) / 60000
  const loss = ((vapour * dryRate) / saturation(30)) * (1 + 0.05 * Math.sqrt(Re)) * (1 + 1.8 * strength)
  if (h.fluid) waterStep(h, loss, dt)
  else h.water = max(0, min(1, h.water + 0.3 * (a.intake || 0) * 0.01 - (loss * 0.01) / h.waterCapacity))
  const basal = 0.000038 * 2 ** ((h.thorax - 25) / 10)
  // Extra sweep has a cost even if a bout fails to lift the body.
  const excursion = a.physical.sweepGain ?? 1
  const metabolic = a.alive
    ? basal * (1 + 0.12 * a.body.legWork + 5 * ((strength * excursion * a.body.frequency) / 218) ** 3)
    : 0
  const conductance = airK + contact * 0.00008 + 0.00022 * strength
  const heatInput = 0.84 * metabolic - loss * 2.43
  h.thorax += (t - h.thorax + heatInput / conductance) * (1 - exp((-dt * conductance) / 0.00335))
  h.air = t
  h.basal = a.alive ? basal : 0
  h.walking = h.basal * .12 * a.body.legWork
  h.metabolic = metabolic
  h.loss = loss
  // Relative slope from control/normoxia WBF medians. Measured air
  // means 23.8 and 29.1 °C correspond to the nominal 24/29 °C groups.
  h.wbf = cut.thermalKinetics ? 1 : min(1.15, max(0.68, (258.85 / 227.1) ** ((h.thorax - 25) / 5.3)))
  h.tempo = cut.thermalKinetics ? 1 : min(1.2, max(0.56, 1.63 ** ((h.thorax - 25) / 10)))
}
export function antennae(w, a, s, env) {
  const row = a.physical.arista.map(([x, y, z]) => {
    const t = temperatureAt(env, x, y, z)
    const humidity = humidityAt(env, w.food, x, y, z)
    return [t, humidity]
  })
  s.temperature = row.map((v) => v[0])
  s.humidity = row.map((v) => v[1])
  s.thirst = a.thermal.fluid ? min(1,max(0,osmo(a.thermal)/55)) : min(1, max(0, (0.94 - a.thermal.water) * 3))
  a.thermal.ambientL = s.temperature[0]
  a.thermal.ambientR = s.temperature[1]
}
