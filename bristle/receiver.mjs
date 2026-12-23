// A labellar sensillum can deflect independently of a taste response.
// These 40 input coordinates are the actual MaleCNS bristle cell indices.
import network from '../motor/oral.json' with { type: 'json' }
import { current } from '../sap/receptor.mjs'
import rates from './rates.json' with { type: 'json' }
import { build, placeMouth, ends } from '../labella/placement.mjs'
import { sensorLevel } from '../labella/wet.mjs'
import { shape } from '../meniscus/cap.mjs'
const { min, max, hypot, sqrt, abs } = Math
export const { groups, cells } = network
export const bristles = groups.bristle
const outputs = [...groups.spread, ...groups.fill]
export const lobes = bristles.map((i) => cells[i][2] - 1)
const maxBend = rates.at(-1)[0]
export function rate(delta) {
  if (!Number.isFinite(delta) || delta < 0) throw Error('无效的刚毛位移')
  if (delta >= maxBend) return rates.at(-1)[1]
  let x = 0,
    y = 0
  for (const [a, b] of rates) {
    if (delta <= a) return y + ((b - y) * (delta - x)) / (a - x)
    x = a
    y = b
  }
}
export function audit(g) {
  const passed = {}
  for (const i of [...bristles, ...outputs]) {
    const x = cells[i]
    if (g.ids[i] !== x[0] || abs(g.sign[i] - x[3]) > 1e-6) throw Error('口器感受器或运动端编号不符')
    const sensory = bristles.includes(i)
    if (Boolean(g.sensory[i]) !== sensory || Boolean(g.motor[i]) === sensory)
      throw Error('感觉、运动身份不同')
  }
  for (const label of ['spread', 'fill']) {
    const wanted = network.edges['bristle>' + label],
      dst = groups[label]
    const expected = new Map()
    for (let j = 0; j < wanted.length; j += 3)
      expected.set(bristles[wanted[j + 1]] + '-' + dst[wanted[j]], wanted[j + 2])
    let contacts = 0,
      links = 0
    const bySide = [0, 0]
    for (const [number, i] of bristles.entries()) {
      const list = g.arbors?.[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
      for (const entry of list) {
        const j = entry & 262143
        if (!dst.includes(j)) continue
        const tag = i + '-' + j,
          count = entry >>> 18
        if (expected.get(tag) !== count) throw Error('刚毛到运动端的投射发生改变')
        expected.delete(tag)
        ++links
        contacts += count
        bySide[lobes[number]] += count
      }
    }
    if (expected.size) throw Error('缺少刚毛投射')
    passed[label] = { links, contacts, bySide }
  }
  return passed
}
export function disable(g, projection) {
  const target = groups[projection]
  const table = g.terminalPolarity?.slice() ?? []
  let n = 0
  for (const src of bristles) {
    const x = g.arbors?.[src] ?? g.links.subarray(g.ptr[src], g.ptr[src + 1])
    const y = table[src]?.slice() ?? new Int8Array(x.length).fill(1)
    for (let k = 0; k < x.length; k++)
      if (target.includes(x[k] & 262143)) {
        y[k] = 0
        n += x[k] >>> 18
      }
    table[src] = y
  }
  if (n !== audit(g)[projection].contacts) throw Error('投射控制不完整')
  return { ...g, terminalPolarity: table }
}
export function areaMesh(end) {
  const c = []
  let total = 0
  for (const [i, j, k] of end.triangles) {
    const a = end.points[i],
      b = end.points[j],
      d = end.points[k]
    const x = b.x - a.x,
      y = b.y - a.y,
      z = b.z - a.z
    const u = d.x - a.x,
      v = d.y - a.y,
      w = d.z - a.z
    total += hypot(y * w - z * v, z * u - x * w, x * v - y * u) / 2
    c.push(total)
  }
  if (!(total > 0)) throw Error('唇瓣表面积为零')
  return c.map((v) => v / total)
}
const cumulative = ends.map(areaMesh)
function random(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32
}
export function makeSites(seed) {
  const count = [0, 0]
  return bristles.map((i, k) => {
    const h = lobes[k]
    const total = h ? 17 : 23
    const q = (random(seed + 111 * h) + count[h]++ / total) % 1
    const b = cumulative[h].findIndex((t) => t > q)
    const ids = ends[h].triangles[b]
    const u = sqrt(random(seed ^ cells[i][0])),
      v = random(seed + cells[i][0])
    return { ids, b, w: [1 - u, u * (1 - v), u * v], lobe: h }
  })
}
function depth(x, y, z, liquid) {
  const r = hypot(x - liquid.x, y - liquid.y)
  if (!liquid.drop) return min(sensorLevel - z, liquid.r - r, z)
  const s = shape(liquid)
  return min(z, s.r - hypot(r, z - s.z))
}
export class BristleField {
  constructor(seed, displacement = 'surface') {
    if (
      displacement !== 'surface' &&
      (!Number.isFinite(displacement) || displacement < 0 || displacement > maxBend)
    )
      throw Error('固定刺激不得超过所测位移')
    this.sites = makeSites(seed)
    this.mode = displacement
    this.rig = build()
    this.bend = new Float64Array(bristles.length)
    this.hz = new Float64Array(bristles.length)
    this.output = [0, 0]
    this.extreme = 0
    this.active = 0
    this.integral = 0
    this.streak = new Uint32Array(bristles.length)
    this.long = 0
  }
  update(pose, hit, food, blocked = false) {
    const map =
      this.mode === 'surface' && pose && hit.some((i) => i >= 0) && !blocked
        ? placeMouth(pose, this.rig)
        : null
    this.active = 0
    for (const [k, { ids, lobe, w }] of this.sites.entries()) {
      const liquid = food[hit[lobe]]
      let deflection = 0
      if (!blocked && pose && liquid?.amount > 0) {
        if (this.mode === 'surface') {
          const p = map.sides[lobe].points
          const value = (key) => p[ids[0]][key] * w[0] + p[ids[1]][key] * w[1] + p[ids[2]][key] * w[2]
          deflection = max(0, 1000 * depth(value('x'), value('y'), value('z'), liquid))
        } else deflection = this.mode
      }
      if (deflection > maxBend) this.extreme++
      this.bend[k] = min(maxBend, deflection)
      this.hz[k] = rate(deflection)
      if (this.hz[k] > 0) {
        this.integral += this.hz[k] * 0.01
        this.active++
        this.long = max(this.long, ++this.streak[k])
      } else this.streak[k] = 0
    }
  }
  input(n) {
    for (let k = 0; k < bristles.length; k++) n.inject(bristles[k], current(this.hz[k]))
  }
  count(n) {
    this.output.fill(0)
    for (let j = 0; j < bristles.length; j++) this.output[lobes[j]] += n.spikes[bristles[j]]
  }
}
