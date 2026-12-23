// Compare every compressed row with the ordinary published graph. Repeat
// through a real filesystem, with short reads/writes and a corrupt shard.
import { packed } from '../central/packed.mjs'
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import {
  readFileSync,
  openSync,
  closeSync,
  writeSync,
  readSync,
  mkdtempSync,
  unlinkSync,
  rmdirSync,
  fsyncSync,
  ftruncateSync,
  fstatSync,
} from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const folder = new URL('../docs/cns/', import.meta.url)
const index = JSON.parse(readFileSync(new URL('index.json', folder)))
const dir = mkdtempSync(join(tmpdir(), 'fly-graph-'))
const path = join(dir, 'local-data')
const fd = openSync(path, 'w+')
const store = {
  getSize: () => fstatSync(fd).size,
  truncate: (k) => ftruncateSync(fd, k),
  flush: () => fsyncSync(fd),
  read: (v, { at }) => readSync(fd, v, 0, Math.min(v.length, 65536), at),
  write: (v, { at }) => writeSync(fd, v, 0, Math.min(v.length, 32768), at),
}
const baseline = withCompartments(graph)
const bytes = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength)
const claimed = createHash('sha256').update(bytes(graph.links)).digest('hex')
function load(file) {
  globalThis.gc?.()
  return gunzipSync(readFileSync(new URL(file, folder)))
}
async function test(kind, storage, budget, expected) {
  const progress = []
  const n = await packed(index, load, (q) => progress.push(q), { store: storage, budget })
  const s = n.pageInfo
  assert.equal(s.downloaded, expected)
  assert.equal(s.hits + s.downloaded, 16)
  assert.equal(progress.length, 15)
  assert.equal(progress.at(-1), 1)
  for (const k of ['n', 'edges', 'contacts', 'one', 'ptr', 'motor', 'sensory', 'ids', 'fanIn', 'sign'])
    assert.deepEqual(n[k], graph[k], k)
  const h = createHash('sha256')
  const cells = withCompartments(n)
  for (let i = 0; i < n.n; i++) {
    const current = n.row(i)
    assert.equal(current.length, graph.ptr[i + 1] - graph.ptr[i])
    h.update(bytes(current))
    const a = baseline.arbors[i]
    if (a) assert.deepEqual(cells.arbors[i], a)
    else assert.equal(cells.arbors[i], current)
  }
  for (let i = n.n; i < cells.n; i++) assert.deepEqual(cells.arbors[i], baseline.arbors[i])
  assert.equal(h.digest('hex'), claimed)
  assert.ok(s.evictions > 0 && s.maxBytes <= budget)
  for (let i = 0; i < graph.n; i += 127)
    assert.deepEqual(n.row(i), graph.links.subarray(graph.ptr[i], graph.ptr[i + 1]))
  console.log(kind, claimed, s)
}
try {
  await test('cold', store, 12 << 20, 16)
  globalThis.gc?.()
  await test('cached', store, 2 << 20, 0)
  globalThis.gc?.()
  writeSync(fd, Buffer.from([0]), 0, 1, index.nodes.raw)
  await test('replaced', store, 5 << 20, 1)
  globalThis.gc?.()
  await test('resident', null, 10 << 20, 16)
  await assert.rejects(
    () =>
      packed(index, async (q) => {
        const b = load(q)
        b[2] ^= 1
        return b
      }),
    /校验失败/,
  )
  console.log('all edges and branch rows match')
} finally {
  closeSync(fd)
  unlinkSync(path)
  rmdirSync(dir)
}
