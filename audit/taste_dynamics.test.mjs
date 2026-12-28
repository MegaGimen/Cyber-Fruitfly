import test from 'node:test'
import assert from 'node:assert/strict'
import rates from '../sap/rates.json' with { type: 'json' }
import { tasteState, transduce, adaptationAt } from '../thirst_circuit/gustation.mjs'
test('normalized time course contains every measured bin and stays at the last point', () => {
  for (const [i, c] of [100, 500].entries()) {
    const train = rates.phasic[i]
    for (let j = 0; j < train.length; j++)
      assert.ok(Math.abs(adaptationAt(c, j + 0.5) - train[j] / train[0]) < 1e-12)
    assert.equal(adaptationAt(c, 9), adaptationAt(c, 100))
  }
})
function stimulus(cut = {}) {
  const q = tasteState(),
    s = { distalMM: [500, 0, 0, 0, 0, 0], sweetLips: [0, 1], sweetLipsMM: [0, 500], waterLips: [0, 0.025] }
  const sample = () => transduce(q, s, cut, 1, 0.01, 0.5, 0.5)
  sample()
  const before = [q.tarsal[0], q.sweet[1]]
  for (let j = 1; j < 800; j++) sample()
  assert.equal(q.tarsal[1], 0)
  assert.equal(q.sweet[0], 0)
  assert.equal(q.water[1], 0.025)
  const last = [q.tarsal[0], q.sweet[1]]
  s.sweetLips[1] = s.distalMM[0] = 0
  for (let j = 0; j < 12000; j++) sample()
  assert.equal(q.tarsal[0], 0)
  assert.equal(q.sweet[1], 0)
  s.sweetLips[1] = 1
  s.distalMM[0] = 500
  sample()
  const recovered = [q.tarsal[0], q.sweet[1]]
  return { before, last, recovered }
}
test('organs recover independently, without suppressing water responses', () => {
  const a = stimulus(),
    b = stimulus({ legAdaptation: true }),
    c = stimulus({ lipAdaptation: true })
  assert.deepEqual(a.before, b.before)
  assert.deepEqual(a.before, c.before)
  assert.ok(a.last.every((v, i) => v < a.before[i]))
  assert.equal(b.last[0], a.before[0])
  assert.equal(b.last[1], a.last[1])
  assert.equal(c.last[1], a.before[1])
  assert.equal(c.last[0], a.last[0])
  assert.deepEqual(a.before, a.recovered)
})
