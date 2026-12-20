// Contact projection for the multirate cohort. Bodies are equal-mass
// spheres, with independent sensory organs. Resolve the normal impulse
// only, neither body knows the other animal's hunger, neural drive or goal.
// The articulated measurements use MuJoCo instead of these spheres.
import { radius } from './mechanics.mjs'
const { min, max, hypot, abs, sin, cos, sqrt } = Math
const sigma = 2 * radius
const clip = (x) => min(1, max(0, x))
function constrain(w, a) {
  const { x, y, z } = w.limits
  if (abs(a.x) > x - radius) {
    a.x = Math.sign(a.x) * (x - radius)
    a.mech.impact(a, -Math.sign(a.x), 0)
  }
  if (abs(a.y) > y - radius) {
    a.y = Math.sign(a.y) * (y - radius)
    a.mech.impact(a, 0, -Math.sign(a.y))
  }
  if (a.z < 0) {
    a.z = 0
    a.vz = max(0, a.vz)
  }
  if (a.z > z) {
    a.z = z
    a.vz = min(0, a.vz)
  }
  let floor = 0
  for (const b of w.boxes) {
    const lo = b.left - radius,
      hi = b.right + radius,
      s = b.bottom - radius,
      n = b.top + radius
    if (a.x <= lo || a.x >= hi || a.y <= s || a.y >= n) continue
    if (a.z >= b.height) {
      floor = max(floor, b.height)
      continue
    }
    const dist = min(a.x - lo, hi - a.x, a.y - s, n - a.y, b.height - a.z)
    if (dist === a.x - lo) {
      a.x = lo
      a.mech.impact(a, -1, 0)
    } else if (dist === hi - a.x) {
      a.x = hi
      a.mech.impact(a, 1, 0)
    } else if (dist === a.y - s) {
      a.y = s
      a.mech.impact(a, 0, -1)
    } else if (dist === n - a.y) {
      a.y = n
      a.mech.impact(a, 0, 1)
    } else {
      a.z = b.height
      floor = b.height
      a.vz = max(0, a.vz)
    }
  }
  a.mech.clearance = a.z - floor
  a.speed = hypot(a.body.vx, a.body.vy)
  a.physical.travel = a.speed
  if (a.mech.clearance < 1e-8) {
    a.physical.support = 1
    a.mech.foot = 1
  }
  if (a.mech.clearance > 0.3) {
    a.physical.support = 0
    a.mech.foot = 0
  }
}
function sensor(a, x, y) {
  const ca = cos(a.yaw),
    sa = sin(a.yaw)
  const projection = ca * x + sa * y
  const tip = clip(2.5 * projection)
  if (tip > a.mech.tip) {
    a.mech.tip = tip
    a.mech.side = ca * y - sa * x
  }
  a.mech.otherContact = 1
}
export function prepare(w, ms) {
  const live = w.flies
  for (let i = 0; i < live.length; i++) {
    const a = live[i],
      m = a.mech
    m.x0 = a.x
    m.y0 = a.y
    m.z0 = a.z
    for (let j = 0; j < i; j++) {
      const b = live[j]
      if (abs(b.x - a.x) < 6 && abs(b.y - a.y) < 6 && abs(b.z - a.z) < 6) ms = min(ms, 10)
    }
  }
  return ms
}
export function contact(w, dt) {
  const live = w.flies
  const info = (w.interaction ??= {
    duration: 0,
    encounters: 0,
    impulses: 0,
    peakOverlap: 0,
    penetration: 0,
    deflected: 0,
  })
  let touched = false
  for (const a of live) a.mech.otherContact = 0
  for (let iter = 0; iter < 48; iter++) {
    let remains = false
    for (let i = 1; i < live.length; i++)
      for (let j = 0; j < i; j++) {
        const a = live[i],
          b = live[j]
        let x = a.x - b.x,
          y = a.y - b.y,
          z = a.z - b.z
        const dx0 = a.mech.x0 - b.mech.x0,
          dy0 = a.mech.y0 - b.mech.y0,
          dz0 = a.mech.z0 - b.mech.z0
        let k = hypot(x, y, z)
        // First contact with the relative swept segment prevents high speed
        // motion from crossing the other side without exchanging an impulse.
        let depth = sigma - k,
          nx = x / k,
          ny = y / k,
          nz = z / k
        if (!iter) {
          const vx = x - dx0,
            vy = y - dy0,
            vz = z - dz0
          const u = dx0 * vx + dy0 * vy + dz0 * vz
          const a2 = vx * vx + vy * vy + vz * vz,
            c0 = dx0 * dx0 + dy0 * dy0 + dz0 * dz0 - sigma * sigma
          const disc = u * u - a2 * c0
          if (u < 0 && disc >= 0 && a2 > 1e-12) {
            const t = (-u - sqrt(disc)) / a2
            if (t >= -1e-6 && t <= 1) {
              nx = (dx0 + t * vx) / sigma
              ny = (dy0 + t * vy) / sigma
              nz = (dz0 + t * vz) / sigma
              depth = sigma - (nx * x + ny * y + nz * z)
              info.deflected++
            }
          }
        }
        if (depth <= 1e-9) continue
        if (!Number.isFinite(nx + ny + nz)) throw Error('ambiguous contact normal')
        const wa = a.alive ? 1 : 0,
          wb = b.alive ? 1 : 0
        if (!(wa + wb)) throw Error('overlap after death')
        const inverse = 1 / (wa + wb)
        const v = (a.body.vx - b.body.vx) * nx + (a.body.vy - b.body.vy) * ny + (a.vz - b.vz) * nz
        const impulse = max(0, -v) * inverse
        if (!iter) {
          touched = true
          info.impulses += impulse
          info.peakOverlap = max(info.peakOverlap, depth)
        }
        for (const [fly, side] of [
          [a, wa],
          [b, -wb],
        ])
          if (side) {
            fly.x += side * nx * depth * inverse
            fly.y += side * ny * depth * inverse
            fly.z += side * nz * depth * inverse
            fly.body.vx += side * nx * impulse
            fly.body.vy += side * ny * impulse
            fly.vz += side * nz * impulse
            sensor(fly, -side * nx, -side * ny)
            constrain(w, fly)
          }
        remains = true
      }
    if (!remains) break
  }
  for (let i = 1; i < live.length; i++)
    for (let j = 0; j < i; j++) {
      const a = live[i],
        b = live[j]
      const error = sigma - hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      info.penetration = max(info.penetration, error)
      if (!(error < 1e-6)) throw Error('unresolved collision ' + error + ' mm')
    }
  if (touched && !info.paired) info.encounters++
  if (touched) info.duration += dt
  info.paired = touched
}
