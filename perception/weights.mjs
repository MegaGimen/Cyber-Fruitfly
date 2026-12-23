// Pairwise cable sensitivity, not a replacement for a multicompartment model.
// The same biological parent can release into several local AL compartments.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { parents } from '../unified/arbors.mjs'
const data = JSON.parse(readFileSync(new URL('../results/unified/perception/cable.json', import.meta.url)))
const keys = data.parameters.radius.flatMap((r) =>
  data.parameters.frequencies.map((hz) => 'radius' + r + '_' + hz + 'Hz'),
)
export const conditions = ['intact', 'unit', ...keys, 'noLH', 'LHonly', 'restore']
export function buildTransfer(g) {
  const targets = new Map()
  const known = new Uint8Array(g.n)
  for (const v of data.neurons) {
    assert.equal(g.ids[v.index], v.body)
    const pairs = new Map()
    for (const row of v.rows) {
      const [src, n, lh, part, ...f] = row
      assert.ok(f.length === keys.length && f.every((z) => z > 0 && Number.isFinite(z)))
      known[src] = 1
      pairs.set(src, { n, lh, part, f, check: 0 })
    }
    targets.set(v.index, pairs)
  }
  const edges = []
  for (let i = 0; i < g.n; i++) {
    const src = i < 165122 ? i : parents[(i - 165122) >> 1]
    const local = g.arbors?.[i]
    const arr = local ?? g.links
    if (!known[src]) continue
    const begin = local ? 0 : g.ptr[i]
    const end = local ? arr.length : g.ptr[i + 1]
    for (let k = begin; k < end; k++) {
      const to = arr[k] & 262143
      const pairs = targets.get(to)
      if (!pairs) continue
      const v = pairs.get(src)
      assert.ok(v)
      v.check += arr[k] >>> 18
      edges.push([i, k - begin, end - begin, v])
    }
  }
  for (const by of targets.values()) for (const v of by.values()) assert.equal(v.check, v.n)
  // The input check is independent of the selected source list.
  for (const [j, by] of targets) {
    let n = 0
    for (const z of by.values()) n += z.check
    assert.equal(n, g.fanIn[j])
  }
  return (key) => {
    const j = keys.indexOf(key)
    assert.ok(conditions.includes(key))
    const mask = Array(g.n)
    for (const [src, k, n, v] of edges) {
      const w = (mask[src] ??= new Float32Array(n).fill(1))
      assert.equal(w[k], 1)
      let gain = 1
      if (j >= 0) gain = v.f[j]
      if (key === 'noLH') gain = (v.n - v.lh) / v.n
      // Probe the LH contribution in isolation with the 50 Hz estimate.
      // Other sites of the same pre/post pair retain their unscaled fraction.
      if (key === 'LHonly') gain = v.part
      w[k] = gain
    }
    return mask
  }
}
