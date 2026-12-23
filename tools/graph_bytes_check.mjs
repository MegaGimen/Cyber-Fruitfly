import { readBlock } from '../observe/community/graph_bytes.mjs'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
const folder = new URL('../docs/cns/', import.meta.url)
const index = JSON.parse(readFileSync(new URL('index.json', folder)))
function blocks(input) {
  let off = 0
  return new Response(
    new ReadableStream({
      pull(controller) {
        if (off === input.length) {
          controller.close()
          return
        }
        const end = Math.min(input.length, off + (off === 0 ? 1 : 32767))
        controller.enqueue(input.subarray(off, end))
        off = end
      },
    }),
  )
}
for (const entry of [index.nodes, ...index.parts]) {
  const src = readFileSync(new URL(entry.file, folder))
  const raw = gunzipSync(src)
  for (const bytes of [src, raw]) {
    const received = await readBlock(blocks(bytes), entry.raw)
    assert.ok(Buffer.from(received).equals(raw))
  }
  console.log('checked', entry.file, entry.raw)
  globalThis.gc?.()
}
for (const [src, n] of [
  [Buffer.alloc(0), 10],
  [Buffer.alloc(4), 5],
  [Buffer.alloc(5), 4],
  [new Uint8Array([31, 139, 6]), 20],
  [Buffer.alloc(4), NaN],
]) {
  await assert.rejects(() => readBlock(blocks(src), n))
}
console.log('16 raw, 16 gzip and 5 broken transfers')
