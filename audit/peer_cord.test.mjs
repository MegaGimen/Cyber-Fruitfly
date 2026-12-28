import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PeerCord, inputStats, inputIndex, inputOrigin, inputGraph } from '../thirst_circuit/peer_cord.mjs'
import { CandidateRoom, CandidateObservation } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import social from '../thirst_circuit/social.json' with { type: 'json' }
import display from '../thirst_circuit/display.json' with { type: 'json' }
import probes from '../perception/panel.json' with { type: 'json' }
import ir52 from '../unified/ir52_ids.json' with { type: 'json' }
import sensors from '../unified/foreleg_ids.json' with { type: 'json' }

test('A compact state for every afferent or readout, no duplicate actuator', () => {
  assert.throws(() => preparedGraph(), /MaleCNS/)
  assert.equal(inputGraph.n, 1589)
  assert.equal(inputGraph.n, inputStats.cells + inputStats.compartments)
  assert.equal(inputGraph.ptr[inputStats.cells + 4], 87860)
  assert.equal(inputGraph.motor.some(Boolean), false)
  for (let i = 0; i < inputGraph.n; i++) assert.equal(inputIndex(inputOrigin(i)), i)
  for (const g of [
    display.groups.seven,
    display.groups.tactile,
    social.groups.va,
    social.groups.da,
    social.groups.tarsal,
  ]) {
    assert.ok(g.every((i) => inputIndex(i) >= 0))
  }
  const cord = new PeerCord()
  for (const group of Object.values(probes)) for (const [j, body] of group) assert.equal(cord.bodyId(j), body)
  const ir = ir52.indices.flat()
  assert.equal(new Set(ir).size, 226)
  for (const i of ir) {
    const j = inputIndex(i)
    assert.ok(j >= 0 && inputGraph.sensory[j] && !inputGraph.motor[j])
  }
  for (const k of ['pc', 'vab', 'ppn', 'mal', 'pip', 'engage', 'an'])
    assert.ok(social.groups[k].every((i) => inputIndex(i) === -1))
})
test('Afferent addresses and output raster identify original cells and respect a sensory cut', () => {
  const q = new PeerCord(),
    p = new PeerCord()
  const a = sensors.indices.ORN_VA1v
  for (const i of a) {
    q.inject(i, 55)
    p.inject(i, 55)
    p.silent[i] = 1
  }
  for (let j = 0; j < 6; j++) {
    q.advance(100)
    p.advance(100)
    assert.ok(a.some((i) => q.spikes[i] > 0))
    assert.ok(a.every((i) => p.spikes[i] === 0))
    assert.equal(p.nEmitted, 0)
    for (const dot of q.raster()) {
      const id = dot & 262143
      assert.equal((dot >>> 18) & 63, q.spikes[id])
      assert.ok(inputIndex(id) >= 0)
    }
  }
  assert.equal(q.bank.graph, p.bank.graph)
  assert.notEqual(q.bank.v, p.bank.v)
  assert.throws(() => q.inject(-1, 1), /Unknown/)
})
test('Single male and two-fly observation use the same preparation without initialising the old graph', () => {
  const w = new CandidateRoom(prepare('life')),
    obs = new CandidateObservation('orchard')
  for (const world of [w, obs.w]) {
    const a = world.flies.find((a) => a.sex === 'M')
    assert.ok(a.rival.core instanceof PeerCord)
    for (let i = 0; i < 6; i++) world.step()
    assert.equal(a.rival.core.bank.graph, inputGraph)
    assert.equal(a.rival.core.clock, 600)
    assert.equal(a.rival.steps, 6)
    assert.ok(world.flies.every((a) => Number.isFinite(a.x + a.y + a.z)))
  }
  assert.throws(() => preparedGraph(), /MaleCNS/)
})

test('Observation.next records every registered afferent and wing sensor on actual display frames', () => {
  for (const key of ['life', 'orchard', 'rivals']) {
    const obs = new CandidateObservation(key)
    obs.next()
    obs.next()
    const a = obs.frame.flies.find((q) => q.pose.sex === 'M')
    assert.ok(a.feedback?.counts)
    for (const tag of Object.keys(probes)) assert.ok(Number.isFinite(a.feedback.counts[tag]), tag)
    assert.ok(a.peripheralOnly)
  }
  assert.throws(() => preparedGraph(), /MaleCNS/)
})
