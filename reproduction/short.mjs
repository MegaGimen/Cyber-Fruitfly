// Publish every predeclared start, including any failure to couple.
// The 30 s checkpoint replay is an equality check only.
import { run } from './continuous.mjs'
import { writeFile, rename, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const path = new URL('../results/reproduction/short-motor.json', import.meta.url)
const tmp = new URL(path + '.tmp')
const cases = ['develop', 'near', 'heldA', 'heldB', 'heldC']
const rows = process.argv.includes('--resume') ? JSON.parse(await readFile(path, 'utf8')) : []
for (const [i, tag] of cases.entries()) {
  if (i < rows.length) {
    assert.equal(rows[i].key, tag)
    continue
  }
  const r = await run(tag, 'intact', 30, true, true)
  console.log(
    'seen',
    tag,
    r.first.song,
    r.first.grasp,
    r.link.first,
    r.link.events.length,
    r.link.longest,
    r.link.seal,
  )
  rows.push(r)
  await writeFile(tmp, JSON.stringify(rows) + '\n')
  await rename(tmp, path)
}
