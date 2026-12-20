import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { run, revision, motorRevision, probeRevision } from '../reproduction/continuous.mjs'
import { sample } from '../reproduction/burrow/calibrate.mjs'
const read = async (k) =>
  JSON.parse(await readFile(new URL('../results/reproduction/' + k + '.json', import.meta.url)))
assert.equal((await read('courtship')).revision, revision)
const record = (await read('short-motor')).find((x) => x.key === 'heldA')
assert.equal(record.revision, motorRevision)
const probe = await run('heldA', 'intact', 5, true, false, true)
assert.equal(probe.revision, probeRevision)
assert.notEqual(probeRevision, motorRevision)
assert.deepEqual(probe.columns.slice(0, record.columns.length), record.columns)
const prev = record.history.filter((x) => x[0] <= 5)
assert.deepEqual(
  probe.history.map((x) => x.slice(0, record.columns.length)),
  prev,
)
const ref = await read('surface-reference'),
  clamps = await read('burrow-clamp')
assert.equal(ref.behavior.completeBurrowing.n + ref.behavior.missingTerminalBout, 176)
const lookup = (form, arm) => clamps.rows.find((x) => x.form === form && x.arm === arm)
for (const form of ['soft', 'rim', 'hardBack']) {
  const row = sample(form, 'intact', {}, false, 0.01, true)
  assert.deepEqual(row, lookup(form, 'intact'))
  if (form === 'soft') {
    assert.ok(Math.abs(row.egg - row.firstPress - ref.behavior.completeBurrowing.median) < 0.1)
  } else {
    assert.ok(row.release > row.firstPress && row.repeated > row.release)
    assert.equal(row.egg, null)
    for (const arm of ['ascending', 'ANXXX254', 'old']) assert.equal(lookup(form, arm).release, null)
  }
}
for (const form of ['soft', 'rim', 'hardBack', 'air', 'half', 'rigid', 'sweet']) {
  for (const arm of ['CMU', 'premotorBridge', 'oviDN']) assert.equal(lookup(form, arm).egg, null)
}
console.log(
  'Verified probe',
  probeRevision.slice(0, 12),
  prev.length,
  'unchanged samples before loading, clamp release and repeated pressure.',
)
