// Convert a measured fraction of horizontal wing excursion into the
// three FlyBody hinge coordinates. Identical skeleton and sign convention
// in the wing chemosensory sampling and the 3-D view. No behavioral labels,
// partner bearing or reference trajectory are used.
import shape from './ir52_shapes.json' with { type: 'json' }
const { atan2, asin, hypot, cos, sin, sqrt, PI, min, max, abs } = Math
const clamp = (x, l, r) => min(r, max(l, x))
function rotate([w, x, y, z], [a, b, c]) {
  const u = 2 * (y * c - z * b),
    v = 2 * (z * a - x * c),
    t = 2 * (x * b - y * a)
  return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]
}
const wrap = (x) => atan2(sin(x), cos(x))
const hinges = shape.wings.map((w, j) => {
  const [cx, cy] = w.pos
  const tip = w.sites.flat().reduce((v, p) => (hypot(...p) > hypot(...v) ? p : v))
  const [x, y, z] = tip
  const rest = w.joints.map((t) => t[4])
  const range = w.joints.map((t) => t[2])
  const [a, b, c] = rest
  const u = x * cos(c) + z * sin(c),
    v = z * cos(c) - x * sin(c)
  const h = y * cos(b) - v * sin(b),
    k = y * sin(b) + v * cos(b)
  const home = rotate(w.rot, [u * cos(a) - h * sin(a), u * sin(a) + h * cos(a), k])
  const sign = j ? -1 : 1
  const folded = atan2(sign * (cy + home[1]), -cx - home[0])
  const norm = w.rot.reduce((s, x) => s + x * x, 0)
  if (abs(norm - 1) > 1e-5) throw Error('Invalid wing frame')
  return {
    cx,
    cy,
    x,
    y,
    z,
    rest,
    range,
    inverse: [w.rot[0], -w.rot[1], -w.rot[2], -w.rot[3]],
    sign,
    folded,
    height: home[2],
    length2: x * x + y * y + z * z,
  }
})
// Excursion is driven by passive elasticity, depressor/abductor moment and
// antagonism in the motor model. At full extension the wing lies transverse
// to the thorax. The smooth change in out-of-plane elevation is a mechanical
// approximation. Use the solution branch continuous with the folded pose.
export function hingeCoordinates(side, excursion, out = new Float64Array(3), offset = 0) {
  const h = hinges[side],
    f = clamp(excursion, 0, 1)
  if (f === 0) {
    for (let j = 0; j < 3; j++) out[offset + j] = h.rest[j]
    return out
  }
  const theta = h.folded + (PI / 2 - h.folded) * f
  const x = -cos(theta),
    y = h.sign * sin(theta),
    z = h.height * (1 - f)
  const cross = x * h.cy - y * h.cx
  const r = x * h.cx + y * h.cy + sqrt(max(0, h.length2 - z * z - cross * cross))
  const [u, v, k] = rotate(h.inverse, [x * r - h.cx, y * r - h.cy, z])
  const pitch = h.rest[2] * (1 - f)
  const px = h.x * cos(pitch) + h.z * sin(pitch),
    pz = h.z * cos(pitch) - h.x * sin(pitch)
  const alpha = asin(clamp(k / hypot(h.y, pz), -1, 1)),
    init = atan2(pz, h.y)
  const rollA = wrap(alpha - init),
    rollB = wrap(PI - alpha - init)
  const roll = abs(rollA - h.rest[1]) < abs(rollB - h.rest[1]) ? rollA : rollB
  const yaw = wrap(atan2(v, u) - atan2(h.y * cos(roll) - pz * sin(roll), px))
  out[offset] = clamp(yaw, ...h.range[0])
  out[offset + 1] = clamp(roll, ...h.range[1])
  out[offset + 2] = clamp(pitch, ...h.range[2])
  return out
}
export function wingPosture(p) {
  const out = new Float64Array(6)
  hingeCoordinates(0, p.displays[0], out)
  hingeCoordinates(1, p.displays[1], out, 3)
  p.hingeWing = out
  return p
}
