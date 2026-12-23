// Large connection tables consist mostly of numbers. Let Rolldown operate
// on the modules and control flow, then stream the original JSON strings to
// the generated worker. This avoids allocating millions of JS syntax nodes.
// JSON.parse preserves negative zero and all the original rounding.
import { rolldown } from 'rolldown'
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const repository = fileURLToPath(new URL('../', import.meta.url))
const tables = new Map()
const replacer = /__CF_NUMBERS_[0-9a-f]{64}__/g
const plugin = {
  name: 'deferred-json-tables',
  load(id) {
    if (!id.endsWith('.json') || statSync(id).size < 8192) return null
    const key = relative(repository, id).replaceAll('\\', '/')
    const name = '__CF_NUMBERS_' + createHash('sha256').update(key).digest('hex') + '__'
    if (tables.has(name)) assert.equal(tables.get(name), id)
    tables.set(name, id)
    return { moduleType: 'js', code: 'export default /* @__PURE__ */JSON.parse(' + name + ')' }
  },
}
const bundle = await rolldown({ input: resolve(process.argv[2]), plugins: [plugin] })
const { output } = await bundle.generate({ format: 'iife', minify: true })
await bundle.close()
assert.equal(output.length, 1)
assert.equal(output[0].type, 'chunk')
const text = output[0].code
async function push(text) {
  if (!process.stdout.write(text)) await once(process.stdout, 'drain')
}
let last = 0,
  bytes = 0
const used = new Set()
for (const t of text.matchAll(replacer)) {
  const key = t[0]
  const path = tables.get(key)
  assert.ok(path, key)
  assert.ok(!used.has(key), 'unexpected table duplication')
  used.add(key)
  await push(text.slice(last, t.index))
  const raw = readFileSync(path, 'utf8')
  bytes += Buffer.byteLength(raw)
  assert.ok(raw.trim().length)
  assert.ok(!raw.includes('__CF_NUMBERS_'))
  await push(JSON.stringify(raw).replaceAll('<', '\\u003c'))
  last = t.index + key.length
}
await push(text.slice(last))
process.stderr.write(process.argv[2] + ' / ' + used.size + ' JSON / ' + bytes + ' bytes\n')
