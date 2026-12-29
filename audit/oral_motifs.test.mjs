import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CandidateRoom,
  UNIFIED_G as g,
  UnifiedLocalCircuit,
  ppk28Response,
} from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import db from '../thirst_circuit/oral_motifs.json' with { type: 'json' }
import {
  pharyngealSample,
  oralSensorCurrents,
  innervateSpread,
  fromMotif,
  oralMotifBase,
  oralMotifEnd,
} from '../thirst_circuit/oral_motifs.mjs'
import { restraintEnd } from '../thirst_circuit/restraint.mjs'
import { terminalCells } from '../thirst_circuit/engagement.mjs'
import muscle from '../motor/oral.json' with { type: 'json' }
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' vs ' + y)
const slots = (t) => g.byType.get(t)
const actual = (t) =>
  slots(t)
    .map((j) => g.nodes[j].bodyId)
    .sort((a, b) => a - b)
test('Current v1 crosswalk identifies the named pairs and the separate former GNG228 target', () => {
  assert.deepEqual(actual('ANXXX462a'), [19480, 514625])
  assert.deepEqual(actual('GNG228'), [17079, 25992])
  assert.deepEqual(actual('GNG042'), [15321, 15734])
  assert.deepEqual(actual('ANXXX462b'), [526948, 558926])
  assert.equal(g.n, oralMotifEnd)
  assert.equal(oralMotifBase, restraintEnd)
  assert.equal(db.nodes.length, 25)
  assert.equal(new Set(g.nodes.map((x) => x.bodyId)).size, g.n)
  for (const n of db.nodes) assert.ok(!terminalCells.includes(n.idx))
  for (const [k, synonym] of Object.entries(db.aliases)) {
    const rows = db.evidence.filter((x) => x[2] === k)
    assert.ok(rows.length > 0 && rows.every((x) => x[3] === 'Shiu 2022: ' + synonym))
  }
  const c = new UnifiedLocalCircuit()
  assert.deepEqual(c.clavicleIdx, slots('ANXXX462a'))
  assert.deepEqual(c.quasimodoIdx, slots('GNG042'))
  assert.deepEqual(c.gng228Idx, slots('GNG228'))
})
test('One signed connection per Fig 6 segment, including the pre-existing motor relay and external MN8', () => {
  const seen = new Set()
  for (const [from, to, n] of [...db.edges, ...db.toCore]) {
    const key = from + '/' + to
    assert.ok(!seen.has(key))
    seen.add(key)
    const links = g.incoming[to].concat(g.motifRows[to] ?? []).filter((pair) => pair[0] === from)
    assert.deepEqual(links, [[from, g.nodes[from].sign * n]])
  }
  for (const [src, dst, fig, local] of db.compare) {
    let total = 0
    for (const [k, row] of g.incoming.entries())
      if (g.nodes[k].type === dst) {
        for (const [i, w] of row.concat(g.motifRows[k] ?? []))
          if (g.nodes[i].type === src) total += Math.abs(w)
      }
    if (dst === 'MN8') for (const [i, , w] of db.toSpread) if (g.nodes[i].type === src) total += w
    assert.equal(total, local, src + ' to ' + dst + ' (figure ' + fig + ')')
  }
  assert.equal(
    db.movedJaw.reduce((u, k) => u + k[2], 0),
    1000,
  )
  for (const r of db.movedJaw)
    assert.ok(db.toCore.some((t) => t[0] === r[0] && t[1] === r[1] && t[2] === r[2]))
})
test('Actual mouth volume and solute set the ten candidate pharyngeal inputs. No bulk reserve or hidden drink command.', () => {
  const c = new UnifiedLocalCircuit(),
    q = { cavity: { chamberNL: 2 }, volume: 0, waterNL: 0, taste: 0, crop: 1 }
  const v = new Float64Array(g.n)
  const run = (cut = {}) => {
    pharyngealSample(c, { digest: q }, cut, ppk28Response)
    oralSensorCurrents(c, v, cut, () => false)
  }
  run()
  assert.ok(v.every((x) => x === 0))
  q.volume = 1 / 150
  q.waterNL = 1
  run()
  for (const k of slots('PhG3').concat(slots('PhG4'))) close(v[k], 0.5)
  q.waterNL = 1 - 0.00062 * 342.3 * 0.5
  q.taste = q.volume
  run()
  for (const k of slots('PhG4')) close(v[k], 0.5 * ppk28Response(0.5))
  for (const k of slots('PhG1a')) close(v[k], 0.5)
  run({ noMalePhWater: true })
  close(v[slots('PhG1b')[0]], 0.5)
  close(v[slots('PhG3')[0]], 0)
  run({ priorOralMotifs: true })
  assert.ok(v.every((x) => x === 0))
})
test('New inhibitory dendrites suppress existing drive and disinhibition cannot create current in a silent terminal', () => {
  const c = new UnifiedLocalCircuit(),
    q = { spread: new Float64Array(muscle.groups.spread.length).fill(0.2) }
  const r = slots('MN9')[0]
  c.v.fill(0)
  close(fromMotif(g, r, c.v, 0.3, {}), 0.3)
  for (const i of slots('GNG015')) c.v[i] = 1
  assert.ok(fromMotif(g, r, c.v, 0.3, {}) < 0.3)
  close(fromMotif(g, r, c.v, 0.3, { priorOralMotifs: true }), 0.3)
  c.v.fill(0)
  close(fromMotif(g, r, c.v, 0, {}), 0)
  for (const i of slots('GNG472')) c.v[i] = 1
  innervateSpread(c, q, {}, null)
  for (const [slot] of db.motor) assert.ok(q.spread[slot] > 0.2)
  innervateSpread(c, q, { MN8: true }, null)
  for (const [slot] of db.motor) assert.equal(q.spread[slot], 0)
})
test('Roundtree and luminal records survive checkpoint and preserve active neural and mechanical state', () => {
  const make = () => ({ w: new CandidateRoom(prepare('pool')) })
  const x = make()
  for (let i = 0; i < 42; i++) x.w.step()
  const a = x.w.flies[0],
    c = a.thirstCandidate.circuit
  assert.ok(c.motif.volumeNL > 0)
  assert.ok(c.v.some((v, i) => i >= db.base && v > 0))
  const y = restoreCandidate(saveCandidate(x, 'mouth-seal'), make, 'mouth-seal')
  for (let i = 0; i < 28; i++) {
    x.w.step()
    y.w.step()
    const b = y.w.flies[0],
      z = b.thirstCandidate.circuit
    assert.deepEqual(c.v, z.v)
    assert.deepEqual(c.motif, z.motif)
    assert.deepEqual(a.digest, b.digest)
    assert.deepEqual(a.oral.spread, b.oral.spread)
  }
})
