import test from 'node:test'
import assert from 'node:assert/strict'
import db from '../thirst_circuit/mouth_touch.json' with { type: 'json' }
import oral from '../motor/oral.json' with { type: 'json' }
import { OralFeedback } from '../motor/oral.mjs'
import { CandidateRoom, UNIFIED_G as g, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { mouthCurrent, touchPotential } from '../thirst_circuit/mouth_touch.mjs'
import { bristleInput } from '../thirst_circuit/labellar.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, [x, y].join(' vs '))
const current = (c, k) => g.byType.get(k).reduce((n, i) => n + c.mouthContact[i], 0)
test('Each new mechanosensory contact is assigned exactly once, with registered peripheral and central owners', () => {
  const used = new Set()
  assert.equal(db.loads.length, 92)
  assert.deepEqual(db.registered, { bristle: { DNge059: 4, GNG014: 3, MN7: 211 }, pharynx: { GNG014: 1971 } })
  for (const [k, source] of Object.entries(db.sources)) {
    for (const [slot, i, n] of db.rows[k]) {
      const [idx, id, name] = source[slot],
        dst = g.nodes[i]
      assert.equal(idx, oral.groups[k][slot])
      assert.deepEqual(oral.cells[idx].slice(0, 2), [id, name])
      assert.equal(g.byBodyId.get(id), undefined)
      assert.ok(g.touchLoads[i] >= n)
      const pair = id + '>' + dst.bodyId
      assert.ok(!used.has(pair))
      used.add(pair)
    }
  }
  assert.equal(used.size, 506)
  assert.equal(
    db.rows.bristle.reduce((n, x) => n + x[2], 0),
    3146,
  )
  assert.equal(
    db.rows.pharynx.reduce((n, x) => n + x[2], 0),
    784,
  )
})
test('Bristle charge, swallowed pressure and inhibitory presynaptic signs are separable without removing existing rows', () => {
  const c = new UnifiedLocalCircuit(),
    o = new OralFeedback()
  o.bristle.fill(1)
  o.pharynx.fill(0.5)
  mouthCurrent(c, o, { noPharynxCollaterals: true })
  assert.equal(current(c, 'GNG015'), 1376)
  assert.equal(current(c, 'GNG089'), 636)
  assert.equal(current(c, 'GNG054'), 441)
  assert.equal(current(c, 'MN7'), 0)
  assert.equal(current(c, 'GNG014'), 0)
  for (const r of g.byType.get('GNG015')) {
    assert.equal(g.nodes[r].sign, -1)
    assert.ok(g.byType.get('MN9').some((j) => g.motifRows[j]?.some(([src, w]) => src === r && w < 0)))
    close(touchPotential(g, r, 0.04, 100), 0.04 + 100 / g.touchLoads[r])
  }
  for (const i of g.byType.get('GNG089')) {
    assert.equal(g.nodes[i].sign, 1)
    const n = g.touchLoads[i]
    close(touchPotential(g, i, 0.04, 100), (0.04 * n + 100) / (n + 100))
  }
  mouthCurrent(c, o, { noLabellarCollaterals: true })
  assert.equal(current(c, 'GNG252'), 0.5 * 347)
  mouthCurrent(c, o, { noTouch015: true })
  assert.equal(current(c, 'GNG015'), 0)
  assert.equal(current(c, 'GNG089'), 636.5)
  mouthCurrent(c, o, { priorMouthTouch: true })
  assert.ok(!c.mouthContact.some(Boolean))
})
test('A type or bodyId cut of aPhM2a reaches all branches of the same current including outside the central graph', () => {
  const ids = new Set(db.sources.pharynx.filter((x) => x[2] === 'aPhM2a').map((x) => x[1]))
  assert.equal(ids.size, 5)
  function sample(cut, mute) {
    const a = new OralFeedback(),
      c = new UnifiedLocalCircuit()
    a.input({ lipTouch: [0.6, 1], bolus: 0.35 }, {})
    bristleInput(c, a, cut, mute, 2.65)
    mouthCurrent(c, a, cut)
    return { input: a.pharynx, fill: a.fill, empty: a.empty, valve: a.valve, charge: c.mouthContact }
  }
  const q = sample({ aPhM2a: true }, null)
  assert.deepEqual(q, sample({}, ids))
  assert.notDeepEqual(q.input, sample({}, null).input)
  assert.ok(q.charge.some(Boolean))
})
test('During drinking the same sample drives central excitation and inhibition, with no contact current before the first touch', () => {
  const w = new CandidateRoom(prepare('pool')),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  let first = null
  for (let k = 0; k < 50; k++) {
    w.step()
    if (!a.jaw.last?.hit.some((x) => x >= 0) && first === null) assert.ok(!c.mouthContact.some(Boolean))
    if (current(c, 'GNG089') > 0 && current(c, 'GNG015') > 0) first ??= w.ms
  }
  assert.ok(first > 0 && a.stats.waterNL > 0)
})
