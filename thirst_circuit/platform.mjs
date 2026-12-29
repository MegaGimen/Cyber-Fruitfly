// A prescribed laboratory input. Nothing in this module can read a
// neuron, select a behavior, set the position of an animal or drive a wing.
const { cos, PI, max } = Math
export function platformHeight(plate, ms) {
  const u = (ms - plate.at) / plate.ramp
  if (u <= 0) return 0
  if (u < 1) return plate.height * 0.5 * (1 - cos(PI * u))
  const t = (ms - plate.at - plate.ramp - plate.hold) / plate.ramp
  if (t <= 0) return plate.height
  if (t >= 1) return 0
  return plate.height * 0.5 * (1 + cos(PI * t))
}
export function attachPlatform(w, height, { at = 2000, ramp = 1000, hold = 1000 } = {}) {
  if (
    ![at, ramp, hold, height].every(Number.isFinite) ||
    height < 0 ||
    height >= w.limits.z ||
    at < 0 ||
    ramp <= 0 ||
    hold < 0
  )
    throw Error('Invalid platform dimensions')
  if (w.food.length || w.boxes.length) throw Error('Uniform test platform requires clear floor')
  for (const a of w.flies) {
    const p = {
      height,
      at,
      ramp,
      hold,
      elapsed: w.ms,
      base: 0,
      level: 0,
      velocity: 0,
      impulse: 0,
      travel: 0,
      steps: 0,
    }
    p.base = p.level = platformHeight(p, p.elapsed)
    if (p.level > a.z) throw Error('Initial platform intersects insect')
    a.mech.stage = p
  }
}
export function beginSurface(p, dt) {
  p.base = p.level
  p.elapsed += dt * 1000
  p.level = platformHeight(p, p.elapsed)
  p.velocity = (p.level - p.base) / dt
  p.impulse = 0
  p.travel += Math.abs(p.level - p.base)
  p.steps++
}
export function relativeFlight(a, p) {
  if (!p || (!p.base && !p.velocity)) return a
  return new Proxy(a, {
    get: (v, k) => (k === 'z' ? max(0, v.z - p.base) : k === 'vz' ? v.vz - p.velocity : v[k]),
  })
}
