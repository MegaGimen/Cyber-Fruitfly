import { test } from 'node:test'
import assert from 'node:assert/strict'
import native from '../motor/projections.json' with { type: 'json' }
import lift from '../motor/initiation.json' with { type: 'json' }
import jump from '../motor/jump-map.json' with { type: 'json' }
import power from '../thirst_circuit/wing_power.json' with { type: 'json' }
import prep from '../thirst_circuit/recruitment.json' with { type: 'json' }
import core from '../thirst_circuit/circuit.json' with { type: 'json' }
import { wingContacts } from '../thirst_circuit/wing_power.mjs'
import { rootPose } from '../labella/motion.mjs'
import { projectors } from '../motor/subgraph.mjs'

test('Every lift, drive and power endpoint is addressed by specimen index', () => {
  const unique = Object.values(power.groups).flat()
  assert.equal(new Set(unique).size, unique.length)
  assert.equal(new Set(unique.map((i) => power.cells[i][0])).size, unique.length)
  assert.deepEqual(power.groups.start, lift.groups.drive)
  assert.deepEqual(
    power.groups.start,
    prep.maps.drive.map((i) => prep.local[i]),
  )
  for (const key of [
    'ifm',
    'contact',
    'moon',
    'wingCS',
    'raise',
    'bank',
    'saccade',
    'drive',
    'boost',
    'bridge',
    'tect',
    'restrict',
  ])
    assert.deepEqual(power.groups[key], native.groups[key])
  for (const key of ['ifm', 'raise', 'steerMN', 'tect', 'restrict', 'jump'])
    assert.deepEqual(lift.groups[key], native.groups[key])
  for (const key of ['BB', 'FG'])
    assert.deepEqual(
      power.groups[key],
      power.maps[key].map((k) => core.unified.nodes[k].idx),
    )
  assert.deepEqual(new Set(lift.groups.upper), new Set(jump.groups.upper))
  assert.deepEqual(jump.groups.wingCS, power.groups.wingCS)
  assert.ok(wingContacts.length > 0)
  for (const [i, j] of wingContacts) assert.equal(native.groups.touchIN[i], power.groups.saccade[j])
})
test('The extension has no self contacts, repeated pairs, or nodes cloned from the base graph', () => {
  const reserved = new Set([
    ...Object.values(native.groups).flat(),
    ...prep.local,
    ...core.unified.nodes.map((t) => t.idx),
  ])
  for (const i of power.groups.relay) assert.ok(!reserved.has(i))
  const pairs = new Set()
  const { P, vec } = projectors(power)
  for (const [name, r] of Object.entries(power.edges)) {
    const [src, dst] = name.split('>')
    assert.ok(!(name in native.edges))
    assert.equal(r.length % 3, 0)
    const presyn = vec(src).fill(1),
      expected = vec(dst),
      actual = vec(dst)
    for (let j = 0; j < r.length; j += 3) {
      const a = power.groups[src][r[j + 1]],
        b = power.groups[dst][r[j]]
      assert.ok(
        Number.isSafeInteger(a) &&
          Number.isSafeInteger(b) &&
          a !== b &&
          Number.isSafeInteger(r[j + 2]) &&
          r[j + 2] > 0,
      )
      const k = a + '/' + b
      assert.ok(!pairs.has(k))
      pairs.add(k)
      expected[r[j]] += r[j + 2] * power.cells[a][3]
    }
    P[name](presyn, actual)
    assert.deepEqual(actual, expected)
  }
  assert.ok(power.groups.moon.every((i) => power.cells[i][3] < 0))
})
test('A supported thorax keeps its pitch while the wings move, unloading restores free posture', () => {
  const still = { z: 0, pitch: 0.05, turn: 0.2, wingL: 0, wingR: 0 }
  const beating = { ...still, wingL: 1.1, wingR: 0.9 }
  assert.deepEqual(rootPose({ ...beating, suspended: 0 }), rootPose(still))
  assert.deepEqual(rootPose({ ...beating, suspended: 1 }), rootPose(beating))
  assert.equal(rootPose({ ...beating, suspended: 0.5 }).pitch, rootPose(beating).pitch * 0.5)
})
