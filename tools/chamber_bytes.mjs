// Compare both browser decoders byte-for-byte, including across a 32 KiB block.
import { decodeBlocks, bytes, unpack } from '../observe/unpack.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
for (const n of [0, 1, 2, 3, 7, 24575, 24576, 24577, 49151, 49152, 49153]) {
  const input = Buffer.alloc(n)
  for (let i = 0; i < n; i++) input[i] = (i * 37 + 148) % 256
  const enc = input.toString('base64')
  assert.ok(input.equals(decodeBlocks(enc)) && input.equals(bytes(enc)))
  assert.equal(bytes(input), input)
}
const preview = process.argv.includes('--preview')
for (const page of [
  process.argv.includes('--labella') ? 'labella' : preview ? 'optic-preview' : 'index',
  'pair',
  'adult',
]) {
  const html = readFileSync(new URL('../docs/' + page + '.html', import.meta.url), 'utf8')
  const assets = JSON.parse(html.split('<script>window.assets=')[1].split('</script>', 1)[0])
  for (const asset of ['mesh', 'lod', 'worker']) {
    const raw = assets[asset],
      reference = Buffer.from(raw, 'base64')
    assert.ok(reference.equals(decodeBlocks(raw)) && reference.equals(bytes(raw)))
    const decompressed = new Uint8Array(await unpack(raw))
    assert.ok(gunzipSync(reference).equals(decompressed))
    console.log(page, asset, reference.length, decompressed.length)
  }
}
