// The node assays use the exact same WASM and graph as the page.
import init from '../../node_modules/@mujoco/mujoco/mujoco.js'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { connectome } from './cns.mjs'
import { createPhysical } from './arena.mjs'
const root = new URL('../../docs/', import.meta.url)
export const read = (name) => readFile(new URL(name, root))
const hash = (x) => createHash('sha256').update(x).digest('hex')
export async function loadGraph(mapped = process.env.CYBER_CNS_MMAP === '1') {
  const index = JSON.parse(await read('cns/index.json'))
  const files = new Map([index.nodes, ...index.parts].map((p) => [p.file, p]))
  assert.equal(files.size, 16)
  assert.equal(
    index.bytes,
    [...files.values()].reduce((s, p) => s + p.bytes, 0),
  )
  const links = mapped ? await (await import('../../tools/map-graph.mjs')).mapGraphEdges(index) : null
  const graph = await connectome(
    index,
    async (name) => {
      // In a tight-memory batch, release the previous decompression buffers
      // at the shard boundary. Never request collection during simulation.
      if (mapped && globalThis.gc) globalThis.gc()
      const bytes = await read('cns/' + name)
      assert.equal(hash(bytes), files.get(name).sha256)
      const b = gunzipSync(bytes)
      return b.byteOffset === 0 && b.byteLength === b.buffer.byteLength
        ? b.buffer
        : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
    },
    undefined,
    links,
  )
  assert.equal(hash(graph.links), index.digest)
  assert.equal(graph.contacts, 124025046)
  assert.equal(graph.one, 10292924)
  return graph
}
export async function loadRuntime(whole = true) {
  const G = JSON.parse(gunzipSync(await read('lab/body.gz')))
  const mj = await init({ wasmBinary: gunzipSync(await read('lab/engine.gz')) })
  const graph = whole ? await loadGraph() : null
  return { mj, G, graph }
}
export { createPhysical }
