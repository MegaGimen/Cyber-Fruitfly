// Validate evidence, including unsuccessful trials. A miss is not a software fault.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mealNL, pumpVolume } from '../../endocrine/hydration.mjs'
const read = async (name) =>
  JSON.parse(await readFile(new URL('../../results/world/water' + name + '.json', import.meta.url)))
const { rows, dt, whole } = await read('')
assert.equal(whole, false)
assert.equal(dt, 0.01)
assert.equal(rows.length, 24)
const seeds = [51421, 70819, 21941]
for (const seed of seeds) {
  const group = rows.filter((r) => r.seed === seed)
  assert.equal(group.length, 4)
  for (const initialWater of [0.64, 0.94]) {
    const r = group.find((r) => r.x === -11 && r.initialWater === initialWater)
    assert.equal(r.steps, 80)
    assert.ok(r.foot > 0)
    assert.equal(r.drankNL > 0, initialWater === 0.64)
  }
  for (const cut of ['intact', 'hygroOpponent'])
    assert.equal(group.find((r) => r.cut === cut && r.x === 0)?.steps, 200)
}
const near = rows.filter((r) => r.seed === 495)
const base = near.find((r) => r.cut === 'intact' && r.initialWater === 0.64 && r.energy === 0.58)
assert.ok(base.drankNL > 0)
for (const cut of ['BiT', 'MN9', 'MN11', 'waterRelay', 'ppk28', 'tarsus'])
  assert.equal(near.find((r) => r.cut === cut).drankNL, 0)
assert.ok(near.find((r) => r.cut === 'ISN').drankNL > base.drankNL)
for (const r of rows) {
  assert.ok(r.drankNL >= 0 && r.drankNL <= mealNL * pumpVolume * r.sips + 1e-8)
  if (r.drankNL > 0) assert.ok(r.lips > 0 && r.first > 0 && r.first <= r.steps)
  assert.ok(r.endEnergy <= r.energy && r.absorbedNL <= r.drankNL)
  assert.ok(Math.abs((r.endWater - r.initialWater) * 650 - r.absorbedNL + r.lossNL) < 1e-7)
}
const full = await read('-whole-smoke')
assert.equal(full.length, 3)
assert.ok(full[0].pure > 0 && full[1].pure === 0 && full[2].pure === 0)
assert.ok(full.every((r) => r.whole && r.steps === 80 && r.ingestedEnergy === 0))
const rec = (await read('-recovery')).rows
assert.equal(rec.length, 2)
for (const { available, series } of rec) {
  assert.equal(series.length, 300)
  for (const [i, [t, water, drank, absorbed, biT, crop, sips]] of series.entries()) {
    assert.equal(t, i + 1)
    assert.ok(water >= 0 && water <= 1 && crop >= 0 && crop <= 1 && biT >= 0 && biT <= 1)
    assert.ok(absorbed <= drank && drank <= sips * pumpVolume * mealNL + 1e-7)
    if (!available) assert.equal(drank, 0)
    if (i > 0) assert.ok(drank >= series[i - 1][2])
  }
  assert.equal(series.at(-1)[1] > 0.64, available)
}
const pilot = await read('-transfer'),
  follow = await read('-transfer-follow')
assert.deepEqual([...new Set([...full, ...pilot].map((r) => r.id))].sort(), [20, 21, 22, 23])
assert.equal(pilot.length, 5)
assert.equal(follow.length, 10)
for (const r of [...pilot, ...follow]) {
  assert.equal(r.path.length, 30)
  assert.ok(r.path.flat().every(Number.isFinite))
  if (r.pure > 0) assert.ok(r.lip > 0)
}
for (const seed of [53681, 65273])
  for (const mirror of [-1, 1])
    for (const cut of ['intact', 'hygro'])
      assert.ok(follow.some((r) => r.seed === seed && r.mirror === mirror && r.cut === cut))
console.log('Water balance, bilateral probes, matched lesions, full graph and transfer records checked.')
