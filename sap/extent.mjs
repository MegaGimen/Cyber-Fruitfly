// Bidirectional neighborhoods without peeking at responses. Keep CSR order.
import { indices, view } from './domain.mjs'
const mask = 262143
const row = (g, i) => g.arbors?.[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
export function depth(g) {
  const outside = new Uint32Array(g.n),
    inside = new Uint32Array(g.n)
  const base = new Uint8Array(g.n)
  for (const [j, i] of indices.entries()) {
    if (view().ids[j] !== g.ids[i] || view().sign[j] !== g.sign[i] || view().fanIn[j] !== g.fanIn[i])
      throw Error('原图和局部编号、符号或输入数不一致 ' + g.ids[i])
    base[i] = 1
    for (const e of row(g, i)) inside[e & mask] += e >>> 18
  }
  for (let i = 0; i < g.n; i++) {
    const src = row(g, i)
    let count = 0
    for (let j = 0; j < src.length; j++) if (base[src[j] & mask]) count += src[j] >>> 18
    outside[i] = count
  }
  return Uint32Array.from(inside, (v, i) => (base[i] ? 4294967295 : Math.min(v, outside[i])))
}
export function expand(g, rank, limit) {
  const map = new Int32Array(g.n).fill(-1),
    idx = []
  for (let i = 0; i < g.n; i++)
    if (rank[i] >= limit) {
      map[i] = idx.length
      idx.push(i)
    }
  const n = idx.length
  if (n === g.n) return { input: g, idx, map }
  const ptr = new Uint32Array(n + 1)
  let total = 0
  for (let i = 0; i < n; i++) {
    const src = row(g, idx[i])
    for (let j = 0; j < src.length; j++) {
      const e = src[j]
      if (map[e & mask] !== -1) {
        ptr[i + 1]++
        total += e >>> 18
      }
    }
    ptr[i + 1] += ptr[i]
  }
  const links = new Uint32Array(ptr[n])
  for (let i = 0; i < n; i++) {
    const src = row(g, idx[i])
    let k = ptr[i]
    for (let j = 0; j < src.length; j++) {
      const e = src[j],
        d = map[e & mask]
      if (d !== -1) links[k++] = d | (e & ~mask)
    }
    if (k !== ptr[i + 1]) throw Error('重建终点不匹配')
  }
  const input = { n, ptr, links, contacts: total, edges: links.length }
  for (const tag of ['sign', 'ids', 'fanIn', 'sensory', 'motor'])
    input[tag] = g[tag].constructor.from(idx, (k) => g[tag][k])
  return { input, idx, map }
}
