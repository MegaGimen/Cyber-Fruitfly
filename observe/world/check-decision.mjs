import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dm5 } from '../../motor/dm5.mjs'
import map from '../../motor/dm5.json' with { type: 'json' }
const data = async (file) =>
  JSON.parse(await readFile(new URL('../../results/world/' + file + '.json', import.meta.url)))
assert.equal(map.src.length, 35)
assert.equal(map.dst.length, 7)
assert.equal(
  map.w.flat().reduce((a, b) => a + b, 0),
  4227,
)
for (const x of [0.001, 0.01, 0.1, 0.5, 0.9]) {
  const test = (l, r, ins = 0.95, cut = {}) => dm5({ dm5L: l, dm5R: r }, ins, cut).bias
  assert.equal(test(x, x), 0)
  assert.ok(test(x, 0) > 0 && test(0, x) < 0)
  assert.ok(test(x, 0, 0.1) < test(x, 0, 0.95))
  assert.equal(test(x, 0, 0, { DTKR: true }), test(x, 0, 1))
}
const a = (await data('vinegar-study')).rows
assert.equal(a.length, 48)
for (const seed of [11003, 37491, 88637, 58963, 93751, 49877])
  for (const side of [-1, 1]) {
    const set = a.filter((r) => r.seed === seed && r.side === side)
    assert.deepEqual(
      set.map((x) => x.cut),
      ['DM5', 'DTKR', 'intact', 'intact'],
    )
    const [cut, dtkr, water, food] = set
    for (const r of set) {
      assert.equal(r.steps, 220)
      assert.ok(r.maxError < 1e-7)
      if (r.firstWater) assert.ok(r.firstLip && r.firstLip <= r.firstWater)
      if (r.firstFood) assert.ok(r.firstSweet && r.firstSweet <= r.firstFood)
    }
    assert.equal(cut.energy, water.energy)
    assert.equal(dtkr.energy, food.energy)
    assert.ok(water.waterNL > 0 && food.foodNL > 0)
  }
const { rows, columns } = await data('causal')
assert.equal(rows.length, 35)
for (let i = 0; i < rows.length; i += 7) {
  const [start, cut, local, both, aff, probe, restore] = rows.slice(i, i + 7)
  assert.deepEqual(
    [start.variant, cut.variant, local.variant, both.variant, aff.variant, restore.variant],
    ['intact', 'cordOut', 'local', 'both', 'afferentOnly', 'restored'],
  )
  assert.deepEqual({ ...start, variant: 'restored' }, restore)
  assert.notEqual(start.digest, cut.digest)
  assert.ok(start.count.legMN > 0)
  if (start.id === 20) assert.ok(start.waterNL > 0 && local.waterNL === 0 && both.waterNL === 0)
  else {
    assert.ok(start.count.ORN_DM5 > 0 && start.count.DM5_lPN > 0)
    assert.equal(probe.count.DM5_lPN, 0)
    assert.ok(local.series.every((row) => row[columns.indexOf('dm5Turn')] === 0))
  }
  for (const r of rows.slice(i, i + 7)) {
    assert.equal(r.seed, start.seed)
    assert.ok(r.series.some((x) => x[columns.indexOf('legAbsL')] > 0 && x[columns.indexOf('legAbsR')] > 0))
    assert.ok(r.series.some((x) => x[columns.indexOf('rostrumForce')] !== 0))
    assert.equal(r.sign, start.sign)
    assert.equal(r.series.length * 10, r.steps)
    assert.ok(r.series.every((x) => x.length === columns.length && x.every(Number.isFinite)))
  }
}
const study = (await data('resource-study')).rows
for (const s of study.filter((x) => x.condition === 'water'))
  assert.equal(s.firstWater !== null, s.cut === 'intact')
for (const s of study.filter((x) => x.condition === 'hungry'))
  assert.equal(s.firstFood !== null, s.cut === 'intact')
const dose = (await data('water-recovery')).rows[0].series
assert.ok(dose.at(-1)[1] > 0.9)
assert.equal(dose.at(-1)[2], dose.at(-61)[2])
console.log('DM5 polarity and 48 mixed-resource trials, 35 paired full-CNS trials and water controls passed')
