import { reference, digest, accelerated } from './preload.mjs'
import { NerveCord } from '../../observe/world/cns.mjs'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
const bytes = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength)
function pair(g, key, source, windows) {
  const a = new NerveCord(g, 0.275, 2000, 0.15)
  const b = new NerveCord(g, 0.275, 2000, 0.15)
  const tracker = createHash('sha256')
  const begin = accelerated
  let js = 0,
    native = 0,
    total = 0,
    visits = 0
  function same(k, round) {
    const v = a[k],
      w = b[k]
    if (ArrayBuffer.isView(v)) {
      if (!bytes(v).equals(bytes(w))) {
        const index = v.findIndex((x, i) => !Object.is(x, w[i]))
        throw Error('Mismatch ' + [key, round, k, index, v[index], w[index]])
      }
    } else assert.equal(v, w, k)
  }
  for (let k = 0; k < windows.length; k++) {
    source(a, k)
    source(b, k)
    const n = windows[k],
      t0 = performance.now()
    const count = reference.call(a, n),
      t1 = performance.now()
    assert.equal(b.advance(n), count)
    native += performance.now() - t1
    js += t1 - t0
    for (const k1 of Object.keys(a)) if (k1 !== 'graph') same(k1, k)
    visits += b.visited
    total += count
    tracker.update(bytes(b.emitted.subarray(0, b.nEmitted))).update(bytes(b.pending))
  }
  assert.equal(accelerated - begin, windows.length)
  assert.ok(total > 0 && visits > 0)
  for (const [k, x] of Object.entries(b)) if (ArrayBuffer.isView(x)) tracker.update(k).update(bytes(x))
  return {
    key,
    windows: windows.length,
    count: total,
    visits,
    sha256: tracker.digest('hex'),
    jsMs: js,
    nativeMs: native,
  }
}
const n = 41,
  edges = 3 * n
const small = {
  n,
  ptr: Uint32Array.from({ length: n + 1 }, (_, i) => 3 * i),
  links: Uint32Array.from({ length: edges }, (_, i) => ((1 + (i % 80)) << 18) | (7 * i + 3) % n),
  sign: Float32Array.from({ length: n }, (_, i) => (i % 3 ? 1 : -0.73)),
  motor: new Uint8Array(n).fill(1),
  sensory: new Uint8Array(n).fill(1),
  fanIn: new Uint32Array(n).fill(80),
}
const reports = []
const stimulus = (c, k) => {
  for (let j = 0; j < 12; j++) c.inject((k + j) % n, k % 3 === 1 ? 0 : 18 + 4 * j)
  c.silent[k % n] = 1
  if (k > 0) c.silent[(k - 1) % n] = 0
}
reports.push(pair(small, 'recurrent', stimulus, [1, 5, 17, 23, 1, 130, 420, 1, 100, 200, 31]))
reports.push(
  pair(
    { ...small, arbors: { 1: Uint32Array.of(0 | (25 << 18)), 2: new Uint32Array(0) } },
    'branches_and_long_decay',
    (c, k) => {
      c.inject(1, k === 0 || k >= 21 ? 45 : 0)
      if (k === 1) c.inject(2, 0)
      if (k === 20) c.inject(2, 18)
    },
    [100, 600, ...Array(19).fill(9000), 50, 100],
  ),
)
if (!process.argv.includes('--small')) {
  const { graph } = await import('../../unified/native_node.mjs')
  const { withCompartments } = await import('../../unified/arbors.mjs')
  const actual = withCompartments(graph)
  const pool = []
  for (let a = 0; a < graph.n; a++) if (graph.sensory[a]) pool.push(a)
  reports.push(
    pair(
      actual,
      'malecns',
      (c, k) => {
        const stride = 13
        for (let i = 0; i < pool.length; i += stride) {
          c.inject(pool[i], (i + 7 * k) % 13 < 4 ? 19 + (i % 11) : 0)
        }
        for (let i = actual.n - 4; i < actual.n; i++) c.inject(i, (k + i) % 6 === 0 ? 17 : 0)
        c.silent[10632] = k % 2
      },
      Array(14).fill(100),
    ),
  )
}
const result = { node: process.versions.node, digest, accelerated, reports }
console.log(JSON.stringify(result))
if (process.argv.includes('--out'))
  writeFileSync(process.argv[process.argv.indexOf('--out') + 1], JSON.stringify(result, null, 2) + '\n')
