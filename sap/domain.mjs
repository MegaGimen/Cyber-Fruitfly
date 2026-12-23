// One compact induced graph. No reconstructed signs, virtual motor endpoints
// or rescaling after deletion. Index conversion keeps physical IDs explicit.
import layout from './slice.json' with { type: 'json' }
const n = layout.cells.length
const byName = new Map(),
  offset = new Map()
const ptr = new Uint32Array(n + 1),
  ids = new Uint32Array(n),
  sign = new Float32Array(n),
  fanIn = new Uint32Array(n)
const sensory = new Uint8Array(n),
  motor = new Uint8Array(n),
  links = []
const original = new Uint32Array(n)
for (const [i, [source, body, key, nt, sum, kind, targets]] of layout.cells.entries()) {
  if (offset.has(source)) throw Error('神经元重复')
  offset.set(source, i)
  original[i] = source
  if (!byName.has(key)) byName.set(key, [])
  byName.get(key).push(i)
  ids[i] = body
  sign[i] = nt
  fanIn[i] = sum
  sensory[i] = +kind.includes('sensory')
  motor[i] = +kind.endsWith('motor')
  for (let k = 0; k < targets.length; k += 2) {
    const j = targets[k],
      w = targets[k + 1]
    if (j >= n || w < 1 || w > 4095) throw Error('突触数无效')
    links.push((w << 18) | j)
  }
  ptr[i + 1] = links.length
}
const graph = {
  n,
  ptr,
  links: Uint32Array.from(links),
  ids,
  sign,
  motor,
  sensory,
  fanIn,
  edges: links.length,
}
// The downloaded count table is in file order. The browser traverses
// destinations in ascending order. Keep both views for an exact comparison.
const originalGraph = graph
const sorted = graph.links.slice()
for (let j = 0; j < n; j++) sorted.subarray(ptr[j], ptr[j + 1]).sort((a, b) => (a & 262143) - (b & 262143))
const chamber = { ...graph, links: sorted }
export const indices = original
export const effectors = layout.mouth
export const index = (i) => {
  const k = offset.get(i)
  if (k === undefined) throw Error('未纳入该细胞 ' + i)
  return k
}
export const type = (t) => {
  const a = byName.get(t)
  if (!a) throw Error('未纳入该类型 ' + t)
  return a
}
export const side = (i) => layout.sides[i]
export const types = layout.cells.map((a) => a[2])
export const sugar = [...type('LB3b'), ...type('LB3c')]
export const water = type('LB3a')
export const view = (cut = [], fileOrder = false) => {
  const graph = fileOrder ? originalGraph : chamber
  if (!cut.length) return graph
  const masks = Array(n),
    nt = sign.slice()
  for (const [from, to] of cut) {
    const source = type(from)
    if (!to) {
      for (const j of source) nt[j] = 0
      continue
    }
    const targets = type(to)
    let count = 0
    for (const j of source) {
      const weights = (masks[j] ??= new Int8Array(ptr[j + 1] - ptr[j]).fill(1))
      for (let z = ptr[j]; z < ptr[j + 1]; z++)
        if (targets.includes(graph.links[z] & 262143)) {
          weights[z - ptr[j]] = 0
          count++
        }
    }
    if (!count) throw Error('没有该投射 ' + from + ' 到 ' + to)
  }
  return { ...graph, sign: nt, terminalPolarity: masks }
}
