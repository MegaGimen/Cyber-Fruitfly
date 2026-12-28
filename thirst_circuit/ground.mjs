// Planar viscous contact at the six tarsi in the thorax frame. The geometry
// and radius of gyration come from the supplied FlyBody model. A leg's
// impulse already contains its contact phase and fore-aft muscle action.
import geometry from './ground.json' with { type: 'json' }
const { cos, sin, max } = Math
const k2 = geometry.yawMM2
export function advanceGround(p, yaw, legs, traction, load, forward, angular, drag, airTurn, env, dt) {
  const ca = cos(yaw),
    sa = sin(yaw)
  let cx = 0,
    cy = 0,
    j = 0,
    moment = 0,
    u = 0,
    weight = 0
  for (let i = 0; i < 6; i++) {
    const arm = geometry.offsetsMM[i]
    const x = arm[0] + legs.foot[i],
      y = arm[1]
    const support = max(0, legs.load[i])
    const v = legs.impulse[i] * traction
    weight += support
    cx += support * x
    cy += support * y
    j += support * (x * x + y * y)
    u += v
    moment -= v * y
  }
  if (weight > 0) {
    cx /= weight
    cy /= weight
    j /= weight
  }
  // Total ground damping is the historical 33 / s. Divide it into
  // loaded contact patches. A yawing fly slips sideways as well as
  // longitudinally at each patch. Integrate these coupled forces together.
  const k = weight > 0 ? 33 * load * dt : 0
  const a = 1 + dt * drag + k
  const fx = p.vx + dt * (ca * forward + drag * env.windX)
  const fy = p.vy + dt * (sa * forward + drag * env.windY)
  const tx = ca * fx + sa * fy + (k * u) / 6
  const ty = -sa * fx + ca * fy
  const rz = p.rot + dt * angular + (k * moment) / (6 * k2)
  const correction = ((k / k2) * (cy * tx - cx * ty)) / a
  const denom = 1 + dt * airTurn + (k / k2) * (j - (k / a) * (cx * cx + cy * cy))
  p.rot = (rz + correction) / denom
  const x = (tx + k * cy * p.rot) / a
  const y = (ty - k * cx * p.rot) / a
  p.vx = ca * x - sa * y
  p.vy = sa * x + ca * y
}
