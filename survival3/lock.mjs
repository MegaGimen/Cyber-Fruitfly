// Resolve the current dependency set before freezing. Preserve and verify the
// historical night coefficients independently of the mutable body revision.
import { signature } from '../night/validation.mjs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import previous from '../wake/registration.json' with { type: 'json' }
import first from '../night/freeze.json' with { type: 'json' }
import { revision } from '../habitat/checkpoint.mjs'
export async function resolveDependencies() {
  const { revision: former, ...night } = first.hashes
  const { revision: current, ...hashes } = await signature()
  assert.deepEqual(night, hashes)
  assert.equal(previous.hashes.revision, former)
  assert.equal(current, revision)
  assert.deepEqual(previous.parameters.neural, first.params)
  for (const file of ['field.mjs', 'geometry.json', 'validate.mjs', 'VALIDATION.md']) {
    const k = '../wake/' + file
    const data = await readFile(new URL(k, import.meta.url))
    hashes[k] = createHash('sha256').update(data).digest('hex')
  }
  assert.deepEqual(previous.hashes, { revision: former, ...hashes })
  return { revision: current, ...hashes }
}
