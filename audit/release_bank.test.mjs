import test from 'node:test'
import assert from 'node:assert/strict'
import { makeBank, integrateRelease, filterReleases, releaseScale } from '../thirst_circuit/release_bank.mjs'
import net from '../thirst_circuit/court_inputs.json' with { type: 'json' }
import social from '../thirst_circuit/social.json' with { type: 'json' }
import start from '../thirst_circuit/recruitment.json' with { type: 'json' }
import main from '../thirst_circuit/circuit.json' with { type: 'json' }
import power from '../thirst_circuit/wing_power.json' with { type: 'json' }
test('the analytical subthreshold jump matches integration every 0.1 ms', () => {
  const a = makeBank(3),
    b = makeBank(3)
  let active = 0,
    prior = null
  for (let i = 0; i < 2000; i++) {
    for (let j = 0; j < 3; j++) {
      const n =
        j === 0 ? 60 * Math.sin(0.08 * i) + 29 : j === 1 ? (i % 23 < 3 ? 390 : 0) : i % 27 === 0 ? -500 : 37
      const off = i % 581 === 0
      const x = integrateRelease(a, j, n, 160, off),
        y = integrateRelease(b, j, n, 160, off, true)
      assert.equal(x, y)
      assert.ok(Math.abs(a.vm[j] - b.vm[j]) < 1e-8)
      assert.ok(Math.abs(a.current[j] - b.current[j]) < 1e-8)
      assert.equal(a.refractory[j], b.refractory[j])
      active += x
      for (let k = 0; k < x; k++) {
        const slot = j * 5 + k
        assert.equal(a.time[slot], b.time[slot])
        assert.ok(a.time[slot] > 0 && a.time[slot] <= 100)
        if (j === 1) {
          const t = 100 * i + a.time[slot]
          if (prior !== null && !off) assert.ok(t - prior >= 22)
          prior = t
        }
      }
    }
  }
  assert.ok(active > 100)
})
test('current is delayed, signed, and individually removable', () => {
  const z = makeBank(2)
  let y = 0
  for (let i = 0; i < 80; i++) {
    integrateRelease(z, 0, 300, 160)
    integrateRelease(z, 1, -300, 160)
    if (i === 0) assert.ok(z.time[0] > 18)
    y = filterReleases(z, 0, y, 0.089, 160)
    assert.equal(z.count[1], 0)
  }
  assert.ok(y > 0)
  assert.ok(z.current[1] < 0)
  assert.ok(Math.abs(z.current[0] - 300 * releaseScale * 160) < 1e-10)
  assert.equal(integrateRelease(z, 0, 300, 160, true), 0)
  assert.equal(z.vm[0] + z.current[0] + z.previous[0], 0)
  assert.ok(z.current[1] < 0)
})
test('every added projection has an unowned intermediate and unmodified endpoint order', () => {
  const existing = new Set([
    ...start.local,
    ...main.unified.nodes.map((n) => n.idx),
    ...Object.values(power.groups).flat(),
    ...Object.values(social.groups).flat(),
  ])
  for (const n of net.groups.middle) assert.ok(!existing.has(n))
  for (const k of ['pc', 'pip', 'pmp', 'engage']) assert.deepEqual(net.groups[k], social.groups[k])
  const flat = Object.values(net.groups).flat()
  assert.equal(flat.length, new Set(flat).size)
  const pairs = new Set()
  for (const [name, edges] of Object.entries(net.edges)) {
    const [src, dst] = name.split('>')
    assert.notEqual(src === 'middle', dst === 'middle')
    for (let i = 0; i < edges.length; i += 3) {
      const a = net.groups[src][edges[i + 1]],
        b = net.groups[dst][edges[i]]
      const key = a + '>' + b
      assert.ok(a !== undefined && b !== undefined && Number.isSafeInteger(edges[i + 2]) && edges[i + 2] > 0)
      assert.ok(!pairs.has(key))
      pairs.add(key)
    }
  }
})
