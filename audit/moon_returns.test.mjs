import test from 'node:test'
import assert from 'node:assert/strict'
import rb from '../thirst_circuit/moon_returns.json' with { type: 'json' }
import landing from '../thirst_circuit/landing_ensemble.json' with { type: 'json' }
import {
  landingState,
  receiveLanding,
  landingInterneurons,
  finishLanding,
} from '../thirst_circuit/landing_ensemble.mjs'
import { jointState } from '../thirst_circuit/leg_posture.mjs'
import { receiveMoonReturns, sendMoon } from '../thirst_circuit/moon_returns.mjs'
import wing from '../thirst_circuit/wing_power.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, a + ' vs ' + b)
const total = (r) => r.reduce((a, q) => a + q[2], 0)
test('No duplicate of the original direct AN06B002 -> DNp10/07, shared relay or male courtship synapses', () => {
  const existing = new Set(rb.existing.map(([i, j]) => 31 * i + j))
  assert.equal(existing.size, 24)
  assert.equal(total(rb.existing), 549)
  for (const [i, j] of [...rb.edges.dn, ...rb.edges.motor]) assert.ok(!existing.has(31 * i + j))
  assert.equal(total(rb.edges.dn), 99)
  assert.equal(total(rb.edges.motor.filter(([, j]) => landing.cells[j].type === 'IN12B018')), 942)
  assert.equal(total(rb.edges.motor.filter(([, j]) => landing.cells[j].type === 'IN12A001')), 128)
  assert.equal(total(rb.edges.recurrent), 38)
  assert.equal(total(rb.edges.back), 13)
})
test('Forward inhibitory current targets only its existing landing unit and preserves input from each of the five separate cells', () => {
  for (const kind of ['dn', 'motor'])
    for (let j = 0; j < 5; j++) {
      const f = { moon: new Float64Array(5) },
        q = landingState()
      f.moon[j] = 0.6
      const vector = kind === 'dn' ? q.input : q.descending
      sendMoon(q, f, kind, { noMoonLoop: true })
      assert.ok(vector.every((x) => !x))
      sendMoon(q, f, kind, {})
      for (let k = 0; k < vector.length; k++)
        close(vector[k], -0.6 * total(rb.edges[kind].filter(([src, dst]) => src === j && dst === k)))
    }
})
test('Recurrent and returning projections read a common previous state while preserving the sign of every contact', () => {
  const q = landingState(),
    f = { moon: new Float64Array([0.3, 0.2, 0.4, 0.7, 0.8]), buf: { moon: new Float64Array(5) } }
  q.bypass = false
  for (let j = 0; j < q.rate.length; j++) q.rate[j] = ((13 * j) % 29) / 29
  for (const cut of [{}, { noMoonReturn: true }, { noLateralMoon: true }, { noMoonLoop: true }]) {
    const v = f.buf.moon.fill(0.15)
    const previous = f.moon.slice()
    receiveMoonReturns(f, q, cut, null)
    assert.deepEqual(f.moon, previous)
    for (let i = 0; i < 5; i++) {
      const n = rb.moon[i][2]
      const x = rb.edges.recurrent
        .filter(([, post]) => post === i && !cut.noLateralMoon)
        .map(([j, , amount]) => -previous[j] * amount)
      const y = rb.edges.back
        .filter(([, post]) => post === i && !cut.noMoonReturn)
        .map(([j, , amount]) => q.rate[j] * amount * rb.landing[j][2])
      const terms = cut.noMoonLoop ? [] : [...x, ...y]
      close(
        v[i],
        (0.15 * n + terms.reduce((s, u) => s + u, 0)) / (n + terms.reduce((s, u) => s + Math.abs(u), 0)),
      )
    }
  }
})
test('Under common visual descending input the direct Moonlander branch can inhibit the six IN12B018 without another movement signal', () => {
  const run = (cut = {}) => {
    const f = {
      moon: new Float64Array(5).fill(1),
      expanding: new Float64Array(motor.groups.loom.length).fill(0.5),
      land: new Float64Array(4).fill(0.65),
      buf: { land: new Float64Array(4) },
    }
    const descent = landingState(),
      joint = jointState()
    const a = {
      thirstCandidate: { wingPower: { descent, relay: new Float64Array(wing.groups.relay.length) } },
      reproductive: { engagement: {} },
    }
    for (let j = 0; j < 18; j++) {
      receiveLanding(a, f, cut)
      landingInterneurons(a, f, cut)
      finishLanding(a, cut, joint)
    }
    return landing.cells.flatMap((v, i) => (v.type === 'IN12B018' ? [descent.rate[i]] : []))
  }
  const x = run(),
    y = run({ noMoonToPre: true })
  assert.equal(x.length, 6)
  assert.ok(x.every((r, i) => r <= y[i]))
  assert.ok(x.some((r, i) => r < y[i]))
})
