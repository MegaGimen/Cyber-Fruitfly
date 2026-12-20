// All external parameters live here. A trial ID is consumed only during
// construction. The sensory interface never receives a seed, ID or label.
import { createHash } from 'node:crypto'
import { target } from './world.mjs'
import { integrate } from './facility.mjs'
import { H, culture } from './daily.mjs'
const { PI } = Math
const sites = [
  {
    a: [-27, -13],
    b: [18, 14],
    w: [4, -19],
    u: [-35, 10],
    v: [-21, 16],
    z: [34, -16],
    origin: [-16, 0],
    bounds: [
      [-6, -4, -18, 3, 6],
      [10, 12, -7, 3, 18],
    ],
  },
  {
    a: [24, -14],
    b: [-28, 8],
    w: [22, 16],
    u: [0, -21],
    v: [32, 8],
    z: [-22, -15],
    origin: [6, -7],
    bounds: [
      [-3, -1, -8, 24, 12],
      [4, 11, 4, 6, 4],
    ],
  },
  {
    a: [-15, 18],
    b: [31, -6],
    w: [-29, -13],
    u: [11, -21],
    v: [-35, 16],
    z: [26, 17],
    origin: [0, 1],
    bounds: [
      [-8, -6, -14, 2, 25],
      [10, 12, -3, 16, 8],
    ],
  },
]
export const tag = 'cyber-adult-survival-V1'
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
export function development(seed, arm = 'normal') {
  const w = culture(seed, arm)
  w.food[1] = target(25, -11, {
    acv: 1,
    molarity: 1,
    units: arm === 'noFood' ? 0 : 15,
    channel: 1,
    protein: arm === 'sweetOnly' ? 0 : 0.7,
    caloric: arm !== 'sweetOnly',
  })
  w.events.push(
    { at: 600, type: 'dust', load: [0.85, 0, 0.65] },
    { at: 30 * H + 120, type: 'dust', load: [0, 0.82, 0] },
  )
  w.events.sort((a, b) => a.at - b.at)
  return integrate(w)
}
