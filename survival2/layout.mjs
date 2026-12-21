// All external parameters live here. A trial ID is consumed only during
// construction. The sensory interface never receives a seed, ID or label.
import { createHash } from 'node:crypto'
import { target } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { H } from '../habitat/daily.mjs'
const { PI } = Math
const sites = [
  {
    a: [-30, 11],
    b: [23, -13],
    w: [-16, -19],
    u: [31, 18],
    v: [-26, -9],
    z: [12, 17],
    origin: [-17, -2],
    bounds: [
      [-6, -4, -4, 19, 10],
      [8, 10, -20, -3, 21],
    ],
  },
  {
    a: [26, 13],
    b: [-24, -14],
    w: [20, -18],
    u: [-14, 19],
    v: [-34, 9],
    z: [-32, -18],
    origin: [5, 5],
    bounds: [
      [-10, -8, -22, 5, 19],
      [16, 18, 1, 19, 5],
    ],
  },
  {
    a: [-22, -16],
    b: [30, 9],
    w: [-35, 14],
    u: [5, -21],
    v: [-19, 17],
    z: [32, -13],
    origin: [-1, 0],
    bounds: [
      [-12, -10, -5, 19, 9],
      [14, 16, -16, 8, 23],
    ],
  },
]
export const tag = 'cyber-adult-survival-V2'
const draw = (layout, slot) => createHash('sha256').update([tag, layout, slot].join('/')).digest()
const perturb = (buf, i, lo, hi) => lo + ((hi - lo) * buf.readUInt32BE(i * 4)) / 4294967296
function individual(buf, j, base) {
  const offset = j ? 4.5 : -0.5
  return {
    x: base[0] + offset + perturb(buf, 1, -1.5, 1.5),
    y: base[1] + j * 4.5 + perturb(buf, 2, -1.5, 1.5),
    energy: perturb(buf, 3, 0.59, 0.72),
    water: perturb(buf, 4, 0.67, 0.76),
    yaw: perturb(buf, 5, -PI, PI),
  }
}
const move = (hour, index, loc) => ({ at: hour * H, type: 'move', index, x: loc[0], y: loc[1] })
export function scene(index, slot, arm = 'normal') {
  const f = sites[index - 1]
  const buf = draw(index, slot)
  const seed = buf.readUInt32BE(0)
  const food = arm !== 'noFood',
    water = arm !== 'noWater',
    caloric = arm !== 'sweetOnly'
  const flies = [individual(buf, 0, f.origin)]
  if (arm === 'shared') flies.push(individual(draw(index, slot + 100), 1, f.origin))
  return integrate({
    seed,
    layout: index,
    control: arm,
    env: { temperature: 24, humidity: 42 },
    flies,
    boxes: f.bounds.map(([left, right, bottom, top, height]) => ({ left, right, bottom, top, height })),
    food: [
      target(...f.a, { acv: 1, molarity: 1, units: food ? 2.2 : 0, caloric }),
      target(...f.b, {
        acv: 1,
        molarity: 1,
        units: food ? 15 : 0,
        channel: 1,
        protein: caloric ? 0.7 : 0,
        caloric,
      }),
      target(...f.w, { water: true, units: water ? 20 : 0 }),
    ],
    events: [
      { at: 600, type: 'dust', load: [0.85, 0, 0.65] },
      { at: 2 * H, type: 'shadow', x: 0, y: 5 },
      move(9, 2, f.u),
      { at: 14 * H, type: 'remove', index: 0 },
      move(26, 1, f.v),
      { at: 30 * H + 120, type: 'dust', load: [0, 0.82, 0] },
      { at: 33 * H, type: 'shadow', x: 13, y: 5 },
      move(39, 2, f.z),
    ],
  })
}
