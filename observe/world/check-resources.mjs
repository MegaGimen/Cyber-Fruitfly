import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { waterIDs } from '../../motor/water.mjs'
import stop from '../../motor/water-halt.json' with { type: 'json' }
import graph from '../../endocrine/extra.json' with { type: 'json' }
const data = async (name) =>
  JSON.parse(await readFile(new URL('../../results/world/' + name + '.json', import.meta.url)))
assert.deepEqual(stop.src, waterIDs)
assert.deepEqual(stop.dst, graph.male.halt[0].dst)
assert.equal(
  stop.w.flat().reduce((a, b) => a + b, 0),
  197,
)
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' ≠ ' + y)
const reserves = await data('reserves')
const fast = reserves.find((x) => x.kind === 'fast')
assert.equal(fast.alive, false)
assert.equal(fast.series.at(-1).e, 0)
assert.ok(fast.series[24].glycogen < 0.025 && fast.series[24].lipid > 0)
assert.ok(fast.series[10].sugar > fast.series[15].sugar && fast.series[22].sugar > 0)
for (const row of reserves) {
  assert.ok(row.maxError < 1e-7)
  for (const r of row.series) {
    close(r.e, r.sugar + r.glycogen + r.lipid)
    close(r.proteinIn, r.proteinGut + r.amino)
    close(r.glucoseUsed + r.glycogenUsed + r.lipidUsed, r.basal + r.walking + r.stroke + r.eggs)
  }
}
const challenge = await data('refeed')
assert.deepEqual(
  challenge.map((r) => r.kind),
  ['withdrawn', 'sweet', 'sugar', 'MN11', 'protein', 'exercise'],
)
assert.deepEqual(
  challenge.map((r) => r.alive),
  [false, false, true, false, true, true],
)
assert.ok(challenge.every((r) => r.error < 1e-7))
assert.ok(challenge[4].budget.amino > 0)
assert.ok(challenge[1].trace.at(-1).consumed > 0)
assert.equal(challenge[3].trace.at(-1).consumed, 0)
const { walking, stroke, basal } = challenge[5].budget
assert.ok(stroke > basal && basal > walking && walking > 0)
const { records } = await data('conflict')
assert.equal(records.length, 24)
assert.ok(records.some((r) => r.overlap > 0))
assert.ok(records.every((r) => r.label !== 'P1' || !r.wing))
const { rows } = await data('resource-study')
assert.equal(rows.length, 60)
for (const seed of [12647, 38261, 71693, 11003, 37491, 88637])
  for (const side of [-1, 1]) {
    const set = rows.filter((r) => r.seed === seed && r.side === side)
    assert.deepEqual(
      set.map((r) => [r.condition, r.cut]),
      [
        ['water', 'intact'],
        ['water', 'hygro'],
        ['thirsty', 'intact'],
        ['hungry', 'intact'],
        ['hungry', 'isnBiT'],
      ],
    )
    for (const r of set) {
      assert.equal(r.steps, 220)
      assert.ok(r.maxError < 1e-7)
      assert.equal(r.firstWater !== null, r.waterNL > 0)
      if (r.firstWater) assert.ok(r.firstLip > 0 && r.firstLip <= r.firstWater)
      if (r.firstFood) assert.ok(r.firstSweet > 0 && r.firstSweet <= r.firstFood)
    }
  }
const resupply = await data('water-resupply')
assert.equal(resupply.series[59][2], 0)
assert.ok(resupply.series[299][1] > resupply.series[59][1] && resupply.series[299][2] > 0)
const free = await data('free-water-80509')
assert.equal(free.series.length, 300)
for (const [j, r] of free.series.entries()) {
  assert.equal(r.t, j + 1)
  assert.ok(r.energy >= 0 && r.nL >= r.absorbed && r.remaining >= 0)
  if (j) assert.ok(r.nL >= free.series[j - 1].nL)
}
console.log('Independent budget, refeeding, contact, projection and free-motion records checked.')
