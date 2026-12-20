// Field and collision queries stay here. Nothing in the neural controller
// receives a patch, coordinate, identity, goal heading, or hazard schedule.
import { temperatureAt } from '../observe/world/weather.mjs'
import { hit } from '../observe/barriers.mjs'
import { traceOdor, panorama } from '../motor/plume.mjs'
import { osmo } from '../endocrine/hydration.mjs'
import { oralSenses } from '../endocrine/feeding.mjs'
const { sin, cos, tanh, abs, hypot, min, max, exp, atan2 } = Math
const clip = (x) => min(1, max(0, x))
export function patch(w, x, y, z) {
  if (z > 0.25) return null
  for (const f of w.food) {
    if (f.amount > 0 && (x - f.x) ** 2 + (y - f.y) ** 2 < f.r * f.r) return f
  }
  return null
}
const sight = [
  [0.78, 0],
  [-0.78, 1],
  [0, 2],
  [0.34, 3],
  [-0.34, 4],
  [1.31, 5],
  [-1.31, 6],
]
// Preflight for adaptive stepping. Same lip kinematics as the actual
// sampler, used solely by the numerical integrator.
export function atLip(w, a) {
  const h = max(0.015, 0.68 - 0.77 * a.proboscis - 0.1 * a.brain.brake * a.mech.foot) + a.z
  if (h > 0.25) return false
  const f = 0.72 - 0.34 * a.proboscis + 0.4 * a.probe,
    q = a.lateral * 0.5 * a.probe
  const co = cos(a.yaw),
    si = sin(a.yaw)
  return Boolean(
    patch(w, a.x + co * f - si * (q + 0.07), a.y + si * f + co * (q + 0.07), h) ||
      patch(w, a.x + co * f - si * (q - 0.07), a.y + si * f + co * (q - 0.07), h),
  )
}
function rays(w, a, s, dt) {
  const v = a.speed,
    z = a.z + 1.32
  let best = 0,
    loom = 0
  const gain = s.stroke * clip((v - 18) / 45)
  const limit = 7 + min(9, v * 0.06) + 8 * s.stroke + 7 * gain
  for (const [angle, i] of sight) {
    if (i > 4 && s.stroke < 0.01) {
      s.retina[i] = 0
      continue
    }
    const theta = a.yaw + angle
    const dx = cos(theta),
      dy = sin(theta)
    let distance = min(
      (Math.sign(dx) * w.limits.x - a.x) / dx || Infinity,
      (Math.sign(dy) * w.limits.y - a.y) / dy || Infinity,
    )
    let height = w.limits.z
    for (const box of w.boxes) {
      if (z > box.height + 2) continue
      const t = hit(a.x, a.y, dx, dy, box)
      if (t > 0 && t < distance) {
        distance = t
        height = box.height
      }
    }
    let response =
      clip(1 - (distance - 1) / (limit - 1)) * clip(atan2(height - z, distance) + atan2(z, distance))
    // A moving conspecific subtends a local angular sector.
    for (const other of w.flies)
      if (other !== a && abs(other.z - a.z) < 2) {
        const x = other.x - a.x,
          y = other.y - a.y,
          along = dx * x + dy * y
        if (along > 0 && abs(dx * y - dy * x) < 1.25) response = max(response, clip((7 - along) / 5))
      }
    s.retina[i] = w.cut.blind ? 0 : response
    best = max(best, s.retina[i])
    loom = max(loom, s.retina[i] * clip(v / 55))
  }
  s.wallL = max(s.retina[0], s.retina[3], s.retina[5])
  s.wallR = max(s.retina[1], s.retina[4], s.retina[6])
  s.front = s.retina[2]
  s.near = best
  // Same polarity as the articulated retina. Left wall suppresses left turns.
  s.flowSide = s.wallR - s.wallL
  s.flow = w.cut.blind ? 0 : (18 * a.vz) / (18 ** 2 + a.mech.clearance ** 2)
  s.surface = w.cut.blind ? 0 : clip(1 - a.mech.clearance / 5)
  s.motion = w.cut.blind ? 0 : clip(v / 75 + abs(a.turn) / 15)
  let shadow = 0,
    lateral = 0
  if (w.threat && !w.cut.blind) {
    const x = w.threat.x - a.x,
      y = w.threat.y - a.y,
      dist = hypot(x, y)
    const radius = min(18, (w.t - w.threat.start) * 90)
    const angular = 2 * atan2(radius, 4 + dist)
    shadow = clip((angular - a.expanded) / 0.08)
    a.expanded = angular
    lateral = sin(atan2(y, x) - a.yaw)
  } else a.expanded = 0
  s.lower = s.upper = s.canopy = 0
  // Approximate lower- and upper-field disk edges in the textured
  // substrate by angular diameter. No range or time-to-impact is sent.
  // A looming edge can recruit landing in flight and startle on foot.
  let expansion = 0
  if (a.thorax && !w.cut.blind && !w.cut.disk) {
    const t = a.thorax
    const floor = 2 * atan2(3.0, 1.32 + a.mech.clearance)
    const ceil = 2 * atan2(6.0, 1.32 + w.limits.z - a.z)
    const lower = max(0, (floor - (t.lower ?? floor)) / dt)
    const upper = max(0, (ceil - (t.upper ?? ceil)) / dt)
    t.lower = floor
    t.upper = ceil
    // Retinal-size-dependent expansion and the angular extent of the
    // approaching surface have distinct gains.
    s.lower = clip(lower / (2.6 + floor)) * clip(floor / 0.9)
    // Angular occupancy persists at zero closing speed. A purely
    // differentiating sensor went silent at the point of collision.
    const dorsal = w.cut.noDorsal ? 0 : clip((ceil - 0.54) / 1.1)
    s.upper = clip(upper / (1.7 + ceil)) * clip(ceil / 0.8)
    s.canopy = dorsal
    // A lower-field feature expands during descent, opposite in sign
    // to the downward image motion elicited by climbing. Keep the
    // lower-field landing drive distinct from frontal escape signals.
    expansion = s.upper * 0.35
    s.surface = max(s.surface, clip(ceil / 0.98) * s.upper, dorsal)
  }
  s.expansion = max(loom * 0.32, shadow, expansion)
  s.expandL = s.expansion * (1 + min(0, lateral))
  s.expandR = s.expansion * (1 - max(0, lateral))
  s.bristleL = w.cut.bristle ? 0 : a.mech.tip * clip(1 + a.mech.side)
  s.bristleR = w.cut.bristle ? 0 : a.mech.tip * clip(1 - a.mech.side)
}
export function sensors() {
  return {
    native: 1,
    humidity: [0, 0],
    temperature: [0, 0],
    retina: [0, 0, 0, 0, 0, 0, 0],
    tarsal: [0, 0, 0, 0, 0, 0],
    waterPads: [0, 0],
    waterLips: [0, 0],
    lipTouch: [0, 0],
    odorL: [0, 0],
    odorR: [0, 0],
    touch: 0,
    social: 0,
    sound: 0,
    vibration: 0,
  }
}
export function sense(w, a, env, dt) {
  const s = a.stimulus,
    co = cos(a.yaw),
    si = sin(a.yaw),
    p = a.body
  s.tempo = a.thermal.tempo
  s.foot = a.mech.foot
  s.stroke = clip(p.stroke)
  s.wingL = p.left
  s.wingR = p.right
  s.rotation = a.turn
  s.forward = co * p.vx + si * p.vy
  s.slip = co * p.vy - si * p.vx
  s.thirst = clip(osmo(a.thermal) / 55)
  s.biT = a.endocrine.prwIn[0]
  s.crop = a.digest.crop
  s.sweet = s.waterFoot = 0
  s.waterPads.fill(0)
  s.tarsal.fill(0)
  s.lipTouch.fill(0)
  s.waterLips.fill(0)
  s.odorL.fill(0)
  s.odorR.fill(0)
  s.left = s.right = s.dm5L = s.dm5R = 0
  const lipHeight = max(0.015, 0.68 - 0.77 * a.proboscis - 0.1 * a.brain.brake * s.foot) + a.z
  const lipFwd = 0.72 - 0.34 * a.proboscis + 0.4 * a.probe
  const lateral = a.lateral * 0.5 * a.probe
  const wind = hypot(env.windX, env.windY)
  let liquid = null
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1
    const x = a.x + co * 0.96 - si * side * 0.13,
      y = a.y + si * 0.96 + co * side * 0.13,
      z = a.z + 1.15 - 0.5 * a.proboscis
    s.temperature[i] = temperatureAt(env, x, y, z)
    let wet = env.humidity
    for (const f of w.food)
      if (f.amount > 0) {
        const dx = f.x - x,
          dy = f.y - y
        const dist = hypot(dx, dy, z)
        const wetness = exp(-max(0, dist - f.r) / 6)
        if (!f.dry) wet += 0.66 * (100 - wet) * wetness
        if (f.aroma > 0 && f.emit !== false) {
          let c = 0.85 * wetness
          if (wind > 0) {
            const advected = traceOdor(dx, dy, z, env.windX, env.windY, w.t)
            c += (advected - c) * min(1, wind / 7)
          }
          for (const wall of w.boxes) if (z < wall.height && hit(x, y, dx, dy, wall) < 1) c *= 0.35
          const v = ((2.5 * c) / (1 + 1.5 * c)) * f.aroma
          if (i) {
            s.right += v
            s.dm5R += v * f.acv
            s.odorR[f.channel] += v
          } else {
            s.left += v
            s.dm5L += v * f.acv
            s.odorL[f.channel] += v
          }
        }
      }
    s.humidity[i] = wet
    const step = clip(a.mech.limb[4] * 1.25)
    const touch = 1 - step + step * clip(0.57 + 1.36 * side * cos(a.mech.swing))
    const fore = 1.1 + 0.28 * side * step * sin(a.mech.swing)
    const tip = patch(
      w,
      a.x + fore * co - si * side * 0.98,
      a.y + fore * si + co * side * 0.98,
      a.z + 0.1 + 0.24 * (1 - touch),
    )
    if (tip) {
      s.tarsal[i] = tip.sweetness * touch
      s.waterPads[i] = tip.aqueous * touch
      s.waterFoot = max(s.waterFoot, tip.aqueous * touch)
    }
    const lip = patch(
      w,
      a.x + co * lipFwd - si * (lateral + side * 0.07),
      a.y + si * lipFwd + co * (lateral + side * 0.07),
      lipHeight,
    )
    if (lip) {
      s.lipTouch[i] = 1
      s.waterLips[i] = lip.aqueous
      s.sweet = max(s.sweet, lip.sweetness)
      if (!lip.dry) liquid = lip
    }
  }
  if (w.carrier) {
    for (let i = 0; i < 2; i++) {
      s.odorL[i] += w.carrier.left[i]
      s.odorR[i] += w.carrier.right[i]
    }
    // Measured DM1 sensitivities determine the parallel innate channel.
    const dm1 = w.carrier.dm1
    s.left += dm1[0] * w.carrier.left[0] + dm1[1] * w.carrier.left[1]
    s.right += dm1[0] * w.carrier.right[0] + dm1[1] * w.carrier.right[1]
  }
  s.social = 0
  s.touch = a.mech.otherContact ?? 0
  for (const other of w.flies)
    if (other !== a && other.alive) {
      const d = hypot(a.x - other.x, a.y - other.y, a.z - other.z)
      s.social += other.plume * exp(-d / 11)
      if (!a.thorax) s.touch = max(s.touch, clip((3 - d) / 1.28))
    }
  s.noise = w.rand() * 2 - 1
  s.diffuse = w.rand() * 2 - 1
  s.driftL = s.driftR = 0
  panorama(s, a.yaw, w.landmark, w.cut.JOwind ? 0 : env.windX, w.cut.JOwind ? 0 : env.windY)
  rays(w, a, s, dt)
  if (w.light === 0) {
    // Blackout acts on retinal contrast, not on motor activity.
    s.retina.fill(0)
    s.stripe = null
    s.flowSide = s.surface = s.motion = s.front = s.near = s.flow = 0
    s.lower = s.upper = s.canopy = s.expansion = s.expandL = s.expandR = s.wallL = s.wallR = 0
  }
  oralSenses(a, s)
  s.oral = a.oral
  return liquid
}
