import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currentLoad, tasteFeedbackBase, tasteFeedbackEnd } from '../thirst_circuit/taste_feedback.mjs'
import { UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
test('Measured inhibitory contacts contribute once at full activity, continuously between zero and full', () => {
  const v = new Float64Array(g.n)
  const before = g.inSum.slice()
  let tested = 0
  for (let i = 0; i < g.n; i++) {
    const site = g.gustatoryShunts[i]
    if (!site) continue
    const contacts = g.incoming[i].filter(([j]) => j >= tasteFeedbackBase && j < tasteFeedbackEnd)
    const count = contacts.reduce((s, [j, w]) => s - w, 0)
    assert.ok(count > 0 && site.baseline > 0)
    assert.equal(g.inSum[i], count + site.baseline)
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      v.fill(fraction)
      const x = currentLoad(g, i, v, true)
      assert.equal(x, site.baseline + fraction * count)
      assert.equal(x, currentLoad(g, i, v, false))
    }
    tested++
  }
  assert.ok(tested > 0)
  assert.ok(g.byType.get('DNge173').every((i) => g.gustatoryShunts[i]))
  assert.deepEqual(before, g.inSum)
})
test('Real loads, terminal release and non-GABA inputs do not change when the feedback neurons become silent', () => {
  const v = new Float64Array(g.n)
  for (let i = 0; i < g.n; i++) {
    if (g.gustatoryShunts[i]) continue
    assert.equal(currentLoad(g, i, v, true), g.dendriticLoad[i] || g.inSum[i])
    v[i] = 1
    assert.equal(currentLoad(g, i, v, true), g.dendriticLoad[i] || g.inSum[i])
  }
})
