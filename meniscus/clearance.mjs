// Read-only, server-side nearest surface checks against the unreduced body.
// Measure in each part's local coordinates instead of updating 19k vertices
// after every pose. A whole sphere includes the portion below the floor,
// so a positive clearance is conservative even for a shallow pinned cap.
import { readFileSync } from 'node:fs'
import { pointTriangle, shape } from './cap.mjs'
import { Vector3, Quaternion } from '../unified/rig_math.mjs'
import { build, placeMouth } from '../labella/placement.mjs'
const { min, max, sqrt } = Math
const local = new URL('../fly-brain/public/body/', import.meta.url)
const layout = JSON.parse(readFileSync(new URL('fly_visual.json', local)))
const bytes = readFileSync(new URL('fly_visual.bin', local))
const axes = ['x', 'y', 'z']
function split(triangles) {
  const box = [
    [Infinity, -Infinity],
    [Infinity, -Infinity],
    [Infinity, -Infinity],
  ]
  for (const t of triangles)
    for (const v of t) {
      for (let i = 0; i < 3; i++) {
        const x = v[axes[i]],
          a = box[i]
        a[0] = min(a[0], x)
        a[1] = max(a[1], x)
      }
    }
  if (triangles.length <= 12) return { box, triangles }
  const size = box.map(([a, b]) => b - a)
  const key = axes[size.indexOf(max(...size))]
  const av = (q) => q[0][key] + q[1][key] + q[2][key]
  triangles.sort((a, b) => av(a) - av(b))
  const half = triangles.length >> 1
  return { box, left: split(triangles.slice(0, half)), right: split(triangles.slice(half)) }
}
const trees = []
for (const r of layout.parts) {
  if (!['head', 'thorax'].includes(r.body)) continue
  const pts = []
  for (let i = 0; i < r.vCount; i++)
    pts.push(new Vector3(...axes.map((_, j) => 10 * bytes.readFloatLE(r.vOff + 12 * i + 4 * j))))
  const tris = []
  for (let i = 0; i < r.iCount; i += 3)
    tris.push(axes.map((_, j) => pts[bytes.readUInt32LE(r.iOff + 4 * (i + j))]))
  const tree = split(tris.slice())
  trees.push({ name: r.geom, body: r.body, tree, tris })
}
function bound(p, b) {
  let d = 0
  for (let i = 0; i < 3; i++) {
    const v = p[axes[i]]
    d += max(0, b[i][0] - v, v - b[i][1]) ** 2
  }
  return d
}
function visit(p, node, d) {
  if (node.triangles) {
    for (const [a, b, c] of node.triangles) d = min(d, pointTriangle(a, b, c, p))
    return d
  }
  const { left: l, right: r } = node
  const x = bound(p, l.box),
    y = bound(p, r.box)
  if (min(x, y) < d) d = visit(p, x < y ? l : r, d)
  if (max(x, y) < d) d = visit(p, x < y ? r : l, d)
  return d
}
export const parts = trees.map((q) => [q.name, q.tris.length])
export class Surfaces {
  constructor() {
    this.rig = build()
    this.center = new Vector3()
    this.inverse = new Quaternion()
  }
  observe(p, food, brute = false) {
    const q = shape(food)
    const rig = placeMouth(p, this.rig)
    let body
    const gaps = {}
    for (const r of trees) {
      if (r.body !== body) {
        body = r.body
        const where = rig[body]
        this.center
          .set(food.x, food.y, q.z)
          .sub(where.x)
          .applyQuaternion(this.inverse.copy(where.q).conjugate())
      }
      const d = visit(this.center, r.tree, Infinity)
      if (brute) {
        const direct = visit(this.center, { triangles: r.tris }, Infinity)
        if (Math.abs(d - direct) > 1e-12) throw Error('网格距离不一致 ' + r.name)
      }
      gaps[r.name] = sqrt(d) - q.r
    }
    return gaps
  }
}
