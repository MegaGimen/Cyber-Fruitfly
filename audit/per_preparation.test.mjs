import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import panel from '../results/audit/per_panel.json' with { type: 'json' }
import { cells, all, measured, profiles, rates, exposures, spiking, summary } from './per_preparation.mjs'
import { releaseScale } from '../thirst_circuit/release_bank.mjs'
test('Measured scaffold and panel have one registered body, area and sign per cell', () => {
  assert.equal(
    createHash('sha256')
      .update(readFileSync(new URL('../results/audit/per_surface.json', import.meta.url)))
      .digest('hex'),
    panel.shaArea,
  )
  assert.equal(cells.length, 123)
  assert.equal(cells.filter((c) => c.inRange).length, 34)
  assert.equal(new Set(all.map((n) => n.bodyId)).size, all.length)
  assert.equal(new Set(all.map((n) => n.idx)).size, all.length)
  const map = all.map(() => new Set()),
    incoming = all.map(() => 0)
  for (const [i, j, n] of panel.rows) {
    assert.ok(i !== j && n > 0 && Number.isSafeInteger(n) && !map[i].has(j))
    map[i].add(j)
    incoming[j] += n
  }
  for (const [j, c] of cells.entries()) {
    assert.equal(c.oralInputs, incoming[j])
    assert.ok(c.oralInputs <= c.inputs && c.panelInputs <= c.oralInputs)
    assert.ok(Math.abs(c.unitEPSPMV - panel.beta / c.areaUM2) < 1e-9)
    assert.ok(
      Math.abs((measured.normalization / c.areaUM2) * (releaseScale / 0.005) * measured.peak - c.unitEPSPMV) <
        1e-9,
    )
  }
})
test('Water and sugar stimuli never activate a different receptor channel', () => {
  assert.deepEqual(
    exposures('sham'),
    Array.from({ length: 10 }, () => [0, 0]),
  )
  assert.equal(exposures('Lau')[0][0], 54.42)
  assert.equal(exposures('Lau').at(-1)[0], 9.76)
  assert.equal(exposures('sweet')[5][0], 0)
  for (const name of profiles)
    for (const a of [rates(name, 'high', 'LB3a'), rates(name, 'sham')])
      assert.ok(a.every((x) => x.every((v) => v === 0)))
})
test('Paired event replay is deterministic and a severed receptor cannot excite a motor neuron', () => {
  const run = (k) => spiking('bounded', 'high', 3, k)
  assert.ok(run('LB3a').every((x) => x.every((v) => v === 0)))
  const a = run(null)
  assert.ok(a.some((x) => x.some((v) => v > 0)))
  assert.deepEqual(a, run(null))
  const c = summary(spiking('unit', 'sugar160', 1, 'MN9'))
  assert.ok(c.MN9.every((v) => v === 0))
  assert.ok(c.GNG108.some((v) => v > 0))
})
