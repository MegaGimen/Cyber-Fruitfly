import test from 'node:test'
import assert from 'node:assert/strict'
import { UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import {
  advanceTerminals, newCholinergicState, recurrentPartners, terminalView, restoreView,
  transfer, fastChannel, slowChannel, evokedChannel,
} from '../thirst_circuit/oral_ach.mjs'
import anatomy from '../thirst_circuit/oral_ach.json' with { type: 'json' }
import config from '../thirst_circuit/engagement.json' with { type: 'json' }

const hz = config.reference.referenceHz
const close = (a, b, e = 1e-11) => assert.ok(Math.abs(a - b) < e, a + ' vs ' + b)
function apply(param, z, v, dt, m, clamp = false) {
  for (let j = 0; j < m; j++) transfer(z, 0, v, dt, param, Math.exp(-dt / param.tau), clamp)
}
test('Central terminal dynamics converge at rest and scale with the exact integrated rate under sustained activation', () => {
  for (const p of [fastChannel, slowChannel, evokedChannel]) {
    const a = newCholinergicState(1).fast
    const b = newCholinergicState(1).slow
    const fixed = newCholinergicState(1).slow
    for (const [n, rate] of [[80, 0.875], [400, 0], [720, 0.125], [640, 1]]) {
      apply(p, a, rate, 0.0025, n)
      apply(p, b, rate, 0.0001, n * 25)
      close(a.available[0], b.available[0], 1e-10)
      close(a.conductance[0], b.conductance[0], 1e-10)
      assert.ok(a.available[0] <= 1 && a.available[0] >= 0)
    }
    apply(p, a, 0.7, 0.0025, 16000)
    apply(p, fixed, 0.7, 0.0025, 16000, true)
    const expected = 1 / (1 + p.refill * p.r * hz * 0.7)
    close(a.available[0], expected)
    close(a.conductance[0], 0.7 * expected)
    close(fixed.conductance[0], 0.7)
    apply(p, a, 0, p.refill, 1)
    close(a.available[0], 1 - (1 - expected) / Math.E)
  }
})
test('A coincident refill and conductance pole stays finite and agrees with independent quadrature', () => {
  const p = evokedChannel, dt = 0.0025
  const v = (1 / p.tau - 1 / p.refill) / (p.r * hz)
  assert.ok(v > 0 && v < 1)
  const z = newCholinergicState(1).slow
  apply(p, z, v, dt, 1)
  const steady = 1 / (1 + hz * v * p.r * p.refill)
  let sum = 0
  for (let k = 0; k < 2000; k++) {
    const s = (k + 0.5) * dt / 2000
    const a = steady + (1 - steady) * Math.exp(-s / p.tau)
    sum += v * a * Math.exp((s - dt) / p.tau) / p.tau * dt / 2000
  }
  close(z.conductance[0], sum)
})
test('Every reciprocal branch is restricted to its receiver. No change at feedforward axons or in the paired reference', () => {
  const peers = recurrentPartners(g)
  // The rejected AH model remains independently testable after removal
  // from the live chamber.
  const prep = () => ({ v: new Float64Array(g.n), vMean: new Float64Array(g.n),
    oralACh: newCholinergicState(g.n), meanACh: newCholinergicState(g.n) })
  const a = prep(), b = prep()
  assert.equal(anatomy.sites.length, 60)
  assert.equal(anatomy.pairs.length, 121)
  assert.equal(anatomy.pairs.reduce((sum, [, , n, m]) => sum + n + m, 0), 7898)
  assert.equal(peers.filter(Boolean).length, 60)
  for (let i = 0; i < g.n; i++) a.v[i] = ((31 * i % 137) + 1) / 138
  const initial = a.v.slice()
  const z = advanceTerminals(a.oralACh, a.v, 0.0025, {})
  assert.equal(advanceTerminals(a.meanACh, a.vMean, 0.0025, { instantCentral: true }), null)
  for (let i = 0; i < g.n; ++i) {
    const v = terminalView(z, peers[i], a.v)
    if (peers[i]) {
      for (let k = 0; k < g.n; k++) {
        if (peers[i].includes(k)) assert.ok(v[k] > 0 && v[k] < a.v[k])
        else assert.equal(v[k], a.v[k])
      }
    } else assert.equal(v, a.v)
    restoreView(z, peers[i], a.v)
  }
  assert.deepEqual(a.v, initial)
  assert.deepEqual(z.view, a.v)
  assert.deepEqual(b.oralACh, a.meanACh)
  assert.ok(a.oralACh.fast.available.every(x => x < 1))
})
