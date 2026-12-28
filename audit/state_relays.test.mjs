import test from 'node:test'
import assert from 'node:assert/strict'
import { UNIFIED_G as g, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import r from '../thirst_circuit/state_relays.json' with { type: 'json' }
import { stateRelayBase, stateRelayEnd } from '../thirst_circuit/state_relays.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'

test('Shared identities, full anatomical loads and signed contacts enter the actual oral integrator', () => {
  assert.equal(stateRelayEnd - stateRelayBase, 19)
  assert.equal(new Set(g.nodes.map((x) => x.idx)).size, g.n)
  assert.equal(new Set(g.nodes.map((x) => x.bodyId)).size, g.n)
  for (const [j, n] of r.loads) {
    assert.equal(g.dendriticLoad[j], n)
    assert.ok(g.inSum[j] > 0 && n >= g.inSum[j])
  }
  const groups = {}
  for (const [i, j, n] of r.edges) {
    const k = g.nodes[i].type + '>' + g.nodes[j].type
    groups[k] = (groups[k] ?? 0) + n
    const edges = g.incoming[j].filter((e) => e[0] === i)
    assert.equal(edges.length, 1, k)
    assert.equal(edges[0][1], g.nodes[i].sign * n)
  }
  assert.equal(groups['PRW075>PRW073'], 1289)
  assert.equal(groups['PRW004>PRW073'], 323)
  assert.ok(groups['PRW073>GNG060'] > 0 && groups['PRW073>GNG064'] > 0)
  assert.equal(r.edges.length, 1076)
})
test('Class, alias and individual IDs silence the same endocrine cells on the same clock', () => {
  const a = new CandidateRoom(prepare('pool')).flies[0]
  const run = (cut) => {
    const c = new UnifiedLocalCircuit()
    const e = {
      glucose: 0.7,
      prw: new Float64Array(4),
      prwIn: new Float64Array(1),
      ipc: new Float64Array(16),
      isn: new Float64Array(4),
    }
    c.initEndocrine(e)
    for (let j = 0; j < 100; j++) c.stepEndocrine(a, e, cut)
    for (const k of ['PRW075', 'PRW004', 'IPC', 'ISN'])
      for (const i of g.byType.get(k)) assert.equal(c.v[i], c.vMean[i])
    return e
  }
  const intact = run({})
  assert.ok(intact.prwIn[0] > 0 && intact.prw.every((v) => v > 0))
  for (const type of ['PRW004', 'PRW075']) {
    const group = run({ [type]: true })
    assert.deepEqual(group, run({ bodyIds: g.byType.get(type).map((i) => g.nodes[i].bodyId) }))
    if (type === 'PRW004') assert.deepEqual(group, run({ BiT: true }))
    assert.notDeepEqual(group, intact)
  }
})
