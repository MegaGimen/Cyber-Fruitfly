// Projection-specific interventions. Every other efferent terminal is left
// intact; positive and negative polarities are never flipped by the assay.
import { groups, g } from './pulse.mjs'
import assert from 'node:assert/strict'
export function interrupt(from, to, expected) {
  const terminalPolarity = Array(g.n)
  let count = 0
  const pairs = []
  for (const i of groups[from]) {
    const row = g.arbors[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
    const gain = new Int8Array(row.length).fill(1)
    for (let k = 0; k < row.length; k++) {
      const j = row[k] & 262143
      if (!groups[to].includes(j)) continue
      gain[k] = 0
      count += row[k] >>> 18
      pairs.push([g.ids[i], g.ids[j], row[k] >>> 18])
    }
    terminalPolarity[i] = gain
  }
  assert.equal(count, expected)
  return { ...g, terminalPolarity, pairs }
}
