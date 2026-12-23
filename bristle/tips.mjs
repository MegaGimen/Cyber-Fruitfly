// A geometric bound and physical intersections are separate quantities.
// Shaft directions are a function of the moving lobe only.
import atlas from './sites.json' with { type: 'json' }
import { Vector3 } from '../unified/rig_math.mjs'
import { ends } from '../labella/placement.mjs'
import { shape } from '../meniscus/cap.mjs'
import { sensorLevel } from '../labella/wet.mjs'
const { hypot, sin, cos, PI, max, min } = Math
export const labels = atlas.direct[0].sites.map((p) => p.name)
if (labels.length !== 31 || new Set(labels).size !== 31) throw Error('感毛坐标数')
const V = (a) => new Vector3(...a)
const lengths = { ...atlas.scaleMm }
const membership = ['L', 'S', 'I'].map((k) => labels.map((v) => +v.startsWith(k)))
export function maskCount(bits) {
  let n = 0
  for (let v = bits; v; v &= v - 1) n++
  return n
}
export function counts(bits) {
  return membership.map((v) => v.reduce((n, flag, j) => n + ((bits >>> j) & flag), 0))
}
export const models = ['direct', 'axis'].flatMap((frame) =>
  [0, 30, 60].flatMap((deg) => ['omit', 'short', 'long'].map((I) => ({ frame, deg, I }))),
)
export class Whiskers {
  constructor({ frame, deg, I }) {
    if (
      !['direct', 'axis'].includes(frame) ||
      ![0, 30, 60].includes(deg) ||
      !['omit', 'short', 'long'].includes(I)
    )
      throw Error('未定义的感毛方向')
    this.frame = frame
    this.deg = deg
    this.I = I
    this.tips = atlas[frame].map(({ sites }, side) =>
      sites.map((p, k) => {
        if (p.name !== labels[k]) throw Error('左右编号不一致')
        const name = p.name[0]
        const length = lengths[name] ?? (I === 'omit' ? 0 : I === 'short' ? lengths.S : lengths.L)
        const angle = (deg * PI) / 180
        const dir = p.normal.map((x, i) => x * cos(angle) + p.tangent[i] * sin(angle))
        if (Math.abs(hypot(...dir) - 1) > 1e-6) throw Error('毛轴未归一化')
        const g = ends[side],
          face = g.triangles[p.face]
        for (const [i, axis] of ['x', 'y', 'z'].entries()) {
          const a = p.weight.reduce((n, x, q) => n + x * g.points[face[q]][axis], 0)
          if (Math.abs(a - p.point[i]) > 1e-7) throw Error('根部未落在已知网格')
        }
        return { name: p.name, length, base: V(p.point), tip: V(p.point.map((x, i) => x + length * dir[i])) }
      }),
    )
    this.root = new Vector3()
    this.apex = new Vector3()
    this.hit = new Int16Array(62).fill(-1)
    this.depth = new Float64Array(62)
  }
  sample(rig, foods) {
    const masks = [0, 0],
      possible = [0, 0],
      below = [0, 0],
      nearest = [Infinity, Infinity]
    this.hit.fill(-1)
    this.depth.fill(0)
    const surfaces = foods.map((f) => (f.drop ? shape(f) : null))
    for (let k = 0; k < 2; k++) {
      const joint = rig[ends[k].name]
      for (let j = 0; j < 31; j++) {
        const point = this.tips[k][j]
        if (!point.length) continue
        const a = this.root.copy(point.base).applyQuaternion(joint.q).add(joint.x)
        const b = this.apex.copy(point.tip).applyQuaternion(joint.q).add(joint.x)
        if (b.z < 0) below[k] |= 1 << j
        for (const [i, f] of foods.entries()) {
          if (!(f.amount > 0)) continue
          const c = surfaces[i]
          const gap = (v) =>
            c
              ? hypot(v.x - f.x, v.y - f.y, v.z - c.z) - c.r
              : max(v.z - sensorLevel, hypot(v.x - f.x, v.y - f.y) - f.r)
          const al = gap(a),
            bl = gap(b)
          nearest[k] = min(nearest[k], bl)
          if (al <= point.length + 1e-9) possible[k] |= 1 << j
          if (bl > 0 || b.z < 0) continue
          if (al > point.length + 1e-8) throw Error('末端触液超出毛长')
          masks[k] |= 1 << j
          this.hit[k * 31 + j] = i
          this.depth[k * 31 + j] = -1000 * bl
          break
        }
      }
    }
    return { masks, possible, below, nearest }
  }
}
