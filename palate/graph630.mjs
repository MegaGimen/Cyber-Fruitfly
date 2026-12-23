import meta from '../results/unified/palate/ref630.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
export const cache = process.env.CYBER_PALATE ?? '/tmp/cyber-palate'
const view = readFileSync(cache + '/ref630.u32')
assert.equal(createHash('sha256').update(view).digest('hex'), meta.digest)
let ofs = 0
function take(k, ctor = Uint32Array) {
  const p = new ctor(view.buffer, view.byteOffset + ofs, k)
  ofs += p.byteLength
  return p
}
const n = meta.n,
  links = take(meta.edges),
  ptr = take(n + 1),
  fanIn = take(n),
  sign = take(n, Int32Array)
assert.equal(ofs, view.byteLength)
export const groups = { sugar: meta.sugar.map((q) => q.index), MN9: [meta.target.index] }
export const g = { n, links, ptr, fanIn, sign, motor: new Uint8Array(n), sensory: new Uint8Array(n) }
for (const j of groups.sugar) g.sensory[j] = 1
g.motor[meta.target.index] = 1
