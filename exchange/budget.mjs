// Update only the thermal source. The measured baseline is routine expenditure,
// not isolated basal respiration. Air, water, and inertial laws remain the same.
import power from './power.json' with { type: 'json' }
import { heat } from '../observe/world/weather.mjs'
const { hypot, min, max, exp } = Math
export function routine(sex, insulin) {
  const p = power[sex]
  if (!p || !Number.isFinite(insulin)) throw Error('缺少体内营养状态')
  return p.starved + (p.fed - p.starved) * min(1, max(0, insulin))
}
export function respirometry({ fixed = false, source = routine } = {}) {
  return function metabolicHeat(a, env, cut = {}, dt = 0.01, food = null) {
    const h = a.thermal
    const previous = h.thorax
    const intensity = min(1.35, a.body.stroke)
    const work = a.body.legWork
    // Keep diet-independent wing work, including failed attempts at takeoff.
    heat(a, env, cut, dt, food)
    if (!a.alive) return
    const basal = h.basal
    const factor = 1 + 0.12 * work
    const measure = source(a.sex, a.h.insulin)
    const newBase = (basal * (measure / 38)) / (fixed ? factor : 1)
    const newFoot = newBase * 0.12 * work
    const delta = newBase - basal + (newFoot - h.walking)
    h.basal = newBase
    h.walking = newFoot
    h.metabolic += delta
    // The original thermal equation is affine in the power at a fixed pose.
    // Add the exact change without integrating water or contact a second time.
    const speed = hypot(a.body.vx - env.windX, a.body.vy - env.windY, a.vz - env.windZ) * 0.001
    const reynolds = (env.rho * speed * 0.0012) / env.mu
    const nu = 2 + 0.6 * Math.sqrt(reynolds) * 0.71 ** (1 / 3)
    const k = ((nu * 0.026) / 0.0012) * 5e-6 + (a.physical.support || 0) * 0.00008 + 0.00022 * intensity
    h.thorax += ((0.84 * delta) / k) * (1 - exp((-dt * k) / 0.00335))
    h.wbf = cut.thermalKinetics ? 1 : min(1.15, max(0.68, (258.85 / 227.1) ** ((h.thorax - 25) / 5.3)))
    h.tempo = cut.thermalKinetics ? 1 : min(1.2, max(0.56, 1.63 ** ((h.thorax - 25) / 10)))
    if (!Number.isFinite(h.thorax + previous) || h.metabolic < 0) throw Error('代谢速率错误')
  }
}
