import test from 'node:test'
import assert from 'node:assert/strict'
import { tasteState } from '../thirst_circuit/gustation.mjs'
import { transduceWater } from '../thirst_circuit/water_transduction.mjs'
import { enableTail, afterRecording, preferred } from '../thirst_circuit/water_tail.mjs'
import record from '../thirst_circuit/water_tail.json' with { type: 'json' }
import bins from '../dew/bins.json' with { type: 'json' }
const close = (x, y) => assert.ok(Math.abs(x - y) < 2e-8, x + ' differs from ' + y)
test('continuations preserve chronological validation scores and agree with the receptor-only table', () => {
  const all = Object.entries(record.models)
  assert.equal(preferred, all.reduce((y, x) => (x[1].score < y[1].score ? x : y))[0])
  for (const [name, q] of all) {
    let average = 0
    for (const [j, f] of q.folds.entries()) {
      assert.equal(f.prefix, 5 + j)
      const target = bins.corrected.slice(f.prefix)
      assert.equal(target.length, f.estimateHz.length)
      const error = target.reduce((s, y, i) => s + Math.abs(f.estimateHz[i] - y), 0) / target.length
      close(error, f.mae)
      average += error / 5
    }
    close(average, q.score)
    for (const [j, sec] of record.samplesSeconds.entries())
      close(afterRecording(1000 * sec, name) * 100, q.continuationHz[j])
  }
})
test('every measured 10 ms sample survives; only uninterrupted exposure past 2 s invokes a continuation', () => {
  const a = tasteState(),
    b = tasteState(),
    c = tasteState()
  enableTail(a)
  enableTail(b)
  for (let i = 0; i < 2000; i++) {
    transduceWater(a, 0, 1, 0, 1, 0.01, {})
    transduceWater(a, 1, 0, 0.5, 1, 0.01, {})
    transduceWater(b, 0, 1, 0, 1, 0.01, { holdWaterTail: true })
    transduceWater(c, 0, 1, 0, 1, 0.01, {})
    if (i < 200) assert.equal(a.waterRelease[0], c.waterRelease[0])
    if (i < 400) close(a.waterRelease[1], (0.5 * bins.corrected[Math.floor(i / 40)]) / 100)
    assert.equal(b.waterRelease[0], c.waterRelease[0])
  }
  assert.deepEqual([...a.wetTotalMs], [20000, 0, 0, 10000])
  assert.deepEqual([...a.waterExposure], [2000, 0, 0, 2000])
  close(a.waterRelease[0], afterRecording(19995))
  close(a.waterRelease[1], 0.5 * afterRecording(9997.5))
  transduceWater(a, 0, 0, 0, 1, 0.01, {})
  assert.equal(a.wetTotalMs[0], 0)
  transduceWater(a, 0, 1, 0, 1, 0.01, {})
  close(a.waterRelease[0], bins.corrected[0] / 100)
})
