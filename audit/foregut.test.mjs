import assert from 'node:assert/strict'
import test from 'node:test'
import {
  frequency,
  split,
  newTract,
  sample,
  deposit,
  passage,
  partitionHeat,
  nourish,
  checkTract,
} from '../thirst_circuit/foregut.mjs'
import { mealNL, hydration, waterStep } from '../endocrine/hydration.mjs'
import { reserves } from '../endocrine/reserves.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
const close = (v, r, tol = 2e-9) => assert.ok(Math.abs(v - r) < tol, `${v} differs from ${r}`)

test('Male crop contractions are not a constant flow or a linear capacity cap', () => {
  for (const [vol, f] of [
    [0, 9],
    [63, 29.33],
    [125, 18],
    [188, 16.91],
    [250, 12.75],
    [400, 12.75],
  ])
    close(frequency(vol), f)
  close(frequency(94), (29.33 + 18) / 2)
  for (const nl of [20, 125, 300]) {
    const t = newTract(),
      q = { crop: nl / mealNL }
    t.cropNL = nl
    passage(q, t, 1, 139, { constantP5: true })
    close(q.crop * mealNL, nl / Math.E)
    close(t.cropNL + t.emptiedNL, nl)
    close(t.contractions, (139 * 18) / 60)
  }
  close(split(0, {}), 0)
  close(split(1, {}), 0.83)
  for (const u of [0, 0.05, 0.3, 0.7, 1]) {
    const portion = split(u, {})
    close(portion * (0.17 + 0.83 * u), 0.83 * u)
    close((1 - portion) * (0.17 + 0.83 * u), 0.17)
  }
})
test('Only mixed material actually leaving the mouth reaches the lumen. Noncaloric sweetness is not sucrose.', () => {
  const t = newTract()
  sample(t, { nutrition: 1, molarity: 0.5, waterFraction: 0.9 }, 4)
  sample(t, { nutrition: 0, molarity: 1, waterFraction: 0.8, sweetness: 1 }, 6)
  sample(t, { nutrition: 0, molarity: 0, waterFraction: 1 }, 10)
  assert.equal(t.takenNMol, 2)
  close(t.oralNMol, 2)
  close(t.ingestedNMol, 0)
  deposit(t, 0.75, 10, t.takenWaterNL * 0.5, 0, 0.1, 0.5)
  close(t.directNL, 2.5)
  close(t.enteredNL, 7.5)
  close(t.oralNMol, 1)
  close(t.cropNMol, 0.75)
  close(t.intestineNMol, 0.25)
  deposit(t, 0, 10, t.takenWaterNL * 0.5, 0, 0.1, 1)
  close(t.oralNMol, 0)
  close(t.ingestedNMol, t.takenNMol)
  close(t.cropNMol, 0.75)
  close(t.intestineNMol, 1.25)
  close(t.cropWaterNL + t.passedWaterNL, t.takenWaterNL)
})
function tracer(ratio) {
  const t = newTract(),
    q = {
      volume: 0,
      crop: (ratio * 100) / mealNL,
      stored: 0.1,
      waterNL: 0,
      cavity: { tract: t, totalTransferredNL: 100, storageNL: 374 },
    }
  const a = { digest: q, thermal: { waterCapacity: 0.65, tempo: 1 }, e: 0.4, h: { insulin: 0.2, akh: 0.1 } }
  hydration(a.thermal, 0.5)
  const d = a.thermal.fluid,
    r = reserves(a)
  r.proteinIn = r.proteinGut = 0.08
  d.swallowed = d.gut = 80
  d.ingestedEnergy = 0.1
  sample(t, { nutrition: 1, molarity: 1, waterFraction: 0.8 }, 100)
  deposit(t, ratio, 100, 80, 0.08, 0.1, 1)
  const thermal = partitionHeat((a, env, cut, dt) => waterStep(a.thermal, 0, dt))
  const run = (duration, cut) => {
    for (let i = 0; i < duration * 10; i++) {
      thermal(a, null, cut, 0.1)
      nourish(a, 0.1, -Math.expm1(-0.1 / 139))
      checkTract(a)
    }
  }
  return { t, q, a, d, r, run }
}
test('Food retained by an isolated crop cannot be absorbed. Release moves all solutes and water.', () => {
  const { t, q, a, d, r, run } = tracer(1)
  run(300, { holdCrop: true })
  close(t.emptiedNL, 0)
  close(d.absorbed, 0)
  close(t.absorbedNMol, 0)
  close(r.amino, 0)
  close(q.stored, 0.1)
  close(a.e, 0.4)
  run(300, {})
  assert.ok(t.emptiedNL > 0 && d.absorbed > 0 && t.absorbedNMol > 0 && r.amino > 0)
  assert.ok(t.cropWaterNL < d.gut && d.gut < 80 && q.stored < 0.1)
  close(t.absorbedNMol / 100, r.amino / 0.08)
  close(t.absorbedNMol / 100, 1 - q.stored / 0.1)
  close(d.gut + d.absorbed, 80)
  close(t.cropNL, q.crop * mealNL)
  close(a.e + q.stored, 0.5)
})
test('The direct branch remains available when crop outflow is blocked. Old incompatible inventories fail.', () => {
  for (const part of [0, 0.35, 0.97]) {
    const { t, d, r, run, a } = tracer(part)
    run(300, { holdCrop: true })
    close(d.absorbed, (1 - part) * 80 * 0.95)
    close(t.cropWaterNL, 80 * part)
    close(t.absorbedNMol, (1 - part) * 100 * (1 - Math.exp(-300 / 139)))
    close(r.amino / 0.08, t.absorbedNMol / 100)
    d.gut = t.cropWaterNL - 1
    assert.throws(() => checkTract(a), /balance/)
  }
})
test('An intact animal preserves sugar, water and the exact two-branch trajectory across a live checkpoint', () => {
  const make = () => ({ w: new CandidateRoom(prepare('dropHalf')) })
  const x = make()
  for (let k = 0; k < 90; k++) x.w.step()
  const a = x.w.flies[0],
    p = a.digest.cavity.tract
  assert.ok(p.takenNL > 0 && p.enteredNL > 0 && p.directNL > 0)
  const saved = saveCandidate(x, 'fluid-test')
  const y = restoreCandidate(saved, make, 'fluid-test')
  assert.deepEqual(y.w.flies[0].digest.cavity.tract, p)
  for (let k = 0; k < 35; k++) {
    x.w.step()
    y.w.step()
    const b = y.w.flies[0]
    assert.deepEqual(b.digest, a.digest)
    assert.deepEqual(b.thermal.fluid, a.thermal.fluid)
    assert.deepEqual(b.reserves, a.reserves)
    assert.deepEqual(b.thirstCandidate.circuit.v, a.thirstCandidate.circuit.v)
    close(p.takenNMol, p.takenNL * 0.5)
    close(p.cropNL, a.digest.crop * mealNL)
    assert.ok(checkTract(a) < 1e-7)
  }
})
