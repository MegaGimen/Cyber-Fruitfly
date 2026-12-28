import assert from 'node:assert/strict'
import test from 'node:test'
import { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import table from '../thirst_circuit/oral_returns.json' with { type: 'json' }
import { prepare } from '../integrated/room_catalog.mjs'
import { chargeOwner, sampleReturnInputs, returnedDrive, returnBase, returnEnd } from '../thirst_circuit/oral_returns.mjs'

test('Every reciprocal contact is either in the incoming matrix or in the returning conductance, once', () => {
  assert.equal(table.nodes.length + table.registeredElsewhere.length, 24)
  assert.equal(new Set(g.nodes.map((x) => x.idx)).size, g.n)
  const pairs = new Set(),
    den = new Map(table.loads)
  for (const [a, b, w] of table.edges) {
    const key = a + '>' + b
    assert.ok(!pairs.has(key))
    pairs.add(key)
    const direct = g.incoming[b].filter(([j]) => j === a)
    const distal = (g.returnRows[b] ?? []).filter(([j]) => j === a)
    assert.equal(direct.length + distal.length, 1, key)
    const row = (b >= returnBase ? direct : distal)[0]
    assert.equal(row[1], w * g.nodes[a].sign)
  }
  assert.equal(returnEnd - returnBase, table.nodes.length)
  for (let i = returnBase; i < returnEnd; i++) {
    assert.equal(g.dendriticLoad[i], den.get(i))
    assert.ok(g.inSum[i] <= den.get(i))
    const outgoing = table.edges.reduce((s, [a, b, w]) => s + (a === i && table.targets.includes(b) ? w : 0), 0)
    const incoming = table.edges.reduce((s, [a, b, w]) => s + (b === i && table.targets.includes(a) ? w : 0), 0)
    assert.ok(incoming >= table.threshold && outgoing >= table.threshold)
  }
})
test('An inactive feedback partner gives zero current and shunt. All active paths enter with their own sign', () => {
  const c = new UnifiedLocalCircuit(),
    i = table.targets[0]
  assert.equal(returnedDrive(c, c.v, i, 13, 41, {}), 13 / 41)
  c.v.fill(1, returnBase)
  for (const post of table.targets) {
    let charge = 0,
      open = 0
    for (const [a, b, w] of table.edges)
      if (b === post) {
        const v = w * g.nodes[a].sign
        charge += v
        open += Math.abs(v)
      }
    assert.equal(returnedDrive(c, c.v, post, 0, 41, {}), charge / (open + 41))
    assert.equal(returnedDrive(c, c.v, post, 13, 41, { noOralReturn: true }), 13 / 41)
  }
})
test('GNG552 and VES043 receive both sets of signals on their existing membranes', () => {
  const w = new CandidateRoom(prepare('life')),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  for (const q of table.registeredElsewhere) {
    const v = q.owner === 'launch' ? a.thirstCandidate.launch.rate : a.reproductive.engagement.terminal.jaw
    const dest = new Float64Array(v.length)
    assert.equal(
      g.nodes.some((x) => x.idx === q.idx),
      false,
    )
    for (const i of table.targets) c.v[i] = 1
    chargeOwner(c, dest, q.owner, {}, null)
    const s = q.incoming.reduce((x, [i, w]) => x + w * g.nodes[i].sign, 0)
    assert.equal(dest[q.slot], q.owner === 'launch' ? s / q.inputCount : s)
    const ids = new Set([q.bodyId])
    chargeOwner(c, dest.fill(0), q.owner, {}, ids)
    assert.equal(dest[q.slot], 0)
    v[q.slot] = 0.5
    sampleReturnInputs(c, a, {}, null)
    for (const [i, count] of q.outgoing) assert.equal(c.oralReturns.extra[i], 0.5 * count * q.sign)
    sampleReturnInputs(c, a, {}, ids)
    for (const [i] of q.outgoing) assert.equal(c.oralReturns.extra[i], 0)
    v[q.slot] = 0
  }
})
test('The four touch views keep the exact canonical membrane value in a free encounter', () => {
  const w = new CandidateRoom(prepare('pool')),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  let active = 0
  for (let tick = 0; tick < 65; tick++) {
    w.step()
    for (const [leg, i] of table.touch) {
      assert.equal(a.brain.legs.touchIN[leg], c.v[i])
      if (c.v[i] > 0) active++
    }
  }
  assert.ok(active > 0)
})
