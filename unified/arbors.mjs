// Local compartments of existing cells, indexed after the biological
// neurons. Keep every input contact and the existing transmitter signs.
// Only presynaptic rows whose destinations change need a second copy.
import da1 from './da1_sites.json' with { type: 'json' }
const mask = (1 << 18) - 1
function verify(ok) {
  if (!ok) throw Error('局部突触坐标与 MaleCNS 原图不匹配')
}
export const parents = da1.parents
export const arbors = {
  il3LN6_L: [da1.original, da1.original + 2],
  il3LN6_R: [da1.original + 1, da1.original + 3],
}
export function withCompartments(g, layout = da1) {
  const start = g.n,
    n = start + layout.counts.length
  verify(!g.arbors && start === layout.original && n < mask)
  const source = (i) => (i < start ? i : layout.parents[(i - start) >> 1])
  const expand = (array) => {
    const copy = new array.constructor(n)
    copy.set(array)
    for (let j = start; j < n; j++) copy[j] = array[source(j)]
    return copy
  }
  const projected = { ...g, arbors: [], n }
  for (const key of ['ids', 'sign', 'motor', 'sensory', 'fanIn']) projected[key] = expand(g[key])
  const moved = new Map()
  for (const [j, i] of layout.parents.entries())
    verify(g.ids[i] === layout.ids[j] && !g.sensory[i] && !g.motor[i])
  for (let j = start; j < n; j++) projected.fanIn[j] = 0
  for (const [a, b, num] of layout.entries) {
    verify((a >= start || b >= start) && a < n && b < n && num > 0 && num <= 4095)
    const i = source(a),
      j = source(b)
    if (!moved.has(i)) moved.set(i, new Map())
    const pending = moved.get(i)
    if (!pending.has(j)) pending.set(j, [])
    pending.get(j).push([a, b, num])
  }
  let total = 0,
    delta = 0
  const branches = Array.from({ length: n - start }, () => [])
  for (const [i, pending] of moved) {
    const row = []
    const sourceRow = g.row?.(i)
    for (let j = g.ptr[i]; j < g.ptr[i + 1]; j++) {
      const packed = sourceRow ? sourceRow[j - g.ptr[i]] : g.links[j],
        t = packed & mask
      if (!pending.has(t)) {
        row.push(packed)
        continue
      }
      let rest = packed >>> 18
      for (const [a, b, num] of pending.get(t)) {
        rest -= num
        total += num
        verify(source(a) === i && source(b) === t && rest >= 0)
        if (b !== t) {
          verify(projected.fanIn[t] >= num)
          projected.fanIn[t] -= num
          projected.fanIn[b] += num
        }
        const next = b | (num << 18)
        if (a === i) row.push(next)
        else branches[a - start].push(next)
        delta++
      }
      if (rest) row.push(t | (rest << 18))
      else delta--
      pending.delete(t)
    }
    verify(pending.size === 0)
    projected.arbors[i] = Uint32Array.from(row)
  }
  branches.forEach((row, j) => {
    const i = start + j
    verify(projected.fanIn[i] === layout.counts[j][0])
    verify(row.reduce((s, w) => s + (w >>> 18), 0) === layout.counts[j][1])
    projected.arbors[i] = Uint32Array.from(row)
  })
  verify(total === layout.moved && projected.fanIn.reduce((s, w) => s + w, 0) === g.contacts)
  projected.computationalEdges = g.edges + delta
  if (g.row) {
    // The small set of remapped branches always has priority over the
    // original rows. Lazy rows use the very same propagation kernel.
    projected.arbors = new Proxy(projected.arbors, {
      get(target, key) {
        if (typeof key !== 'string' || key === 'length' || !Number.isInteger(+key)) return target[key]
        return target[key] ?? g.row(+key)
      },
    })
  }
  return projected
}
