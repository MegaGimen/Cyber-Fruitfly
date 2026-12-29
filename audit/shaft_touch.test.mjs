import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { sites, responseAt } from '../thirst_circuit/shaft_touch.mjs'
import { Whiskers } from '../bristle/tips.mjs'
import { placeMouth, build } from '../labella/placement.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import m from '../motor/oral.json' with { type: 'json' }
import rates from '../bristle/rates.json' with { type: 'json' }
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b)
test('Each committed assignment preserves side, counts, one measurement per shaft and the original displacement values', () => {
  const seen = new Set()
  for (let j = 0; j <= 3; j++) {
    const ix = sites(j)
    assert.equal(ix.length, 40)
    assert.equal(new Set(ix).size, 40)
    assert.equal(ix.filter((k) => k < 31).length, 23)
    for (const [k, i] of ix.entries()) assert.equal(Math.floor(i / 31), m.cells[m.groups.bristle[k]][2] - 1)
    seen.add([...ix].join(','))
  }
  assert.equal(seen.size, 4)
  assert.equal(responseAt(0), 0)
  for (const [x, hz] of rates) close(responseAt(x), hz)
  close(responseAt(50), rates.at(-1)[1])
})
test('Rebuild the 62 tips from actual pre-transfer geometry on each tick. A dry lip never withdraws a drop.', () => {
  for (const [scene, count] of [
    ['pool', 55],
    ['dropSip', 55],
  ]) {
    const w = new CandidateRoom(prepare(scene)),
      a = w.flies[0],
      c = a.thirstCandidate.circuit
    const tips = new Whiskers({ frame: 'direct', deg: 0, I: 'short' }),
      probe = build(),
      ix = sites()
    let aTick = 0,
      varied = 0
    const pre = new Float64Array(ix.length)
    for (let k = 0; k < count; k++) {
      const food = w.food.map((f) => ({ ...f }))
      w.step()
      const q = c.shafts,
        s = a.jaw.last
      assert.equal(q.frames, k + 1)
      assert.equal(q.at, w.ms)
      if (s) tips.sample(placeMouth(s.pose, probe), food)
      let active = 0,
        high = 0
      for (let j = 0; j < ix.length; j++) {
        const raw = s ? tips.depth[ix[j]] : 0
        close(q.depth[j], raw)
        const hz = responseAt(raw)
        close(q.hz[j], hz)
        const target = hz / rates.at(-1)[1]
        pre[j] += (target > pre[j] ? 0.68 : 0.27) * (target - pre[j])
        close(a.oral.bristle[j], pre[j])
        if (raw > 0) active++
        if (raw > 12) high++
      }
      assert.equal(q.active, active)
      assert.equal(q.high, high)
      if (active) aTick++
      if (active && active < 40) varied++
      if (!s || s.index < 0)
        for (let j = 0; j < food.length; j++) assert.equal(w.food[j].amount, food[j].amount)
    }
    assert.ok(aTick > 0 && varied > 0, scene)
  }
})
test('Restoring an immersed fly restores sensor history and does not share the pose scratch buffer', () => {
  const create = () => ({ w: new CandidateRoom(prepare('pool')) })
  const s = create()
  for (let k = 0; k < 36; k++) s.w.step()
  const t = restoreCandidate(saveCandidate(s, 'shaft-sample'), create, 'shaft-sample')
  for (let k = 0; k < 28; k++) {
    s.w.step()
    t.w.step()
    const a = s.w.flies[0],
      b = t.w.flies[0],
      x = a.thirstCandidate.circuit,
      y = b.thirstCandidate.circuit
    assert.deepEqual(x.shafts, y.shafts)
    assert.deepEqual(a.oral.bristle, b.oral.bristle)
    assert.deepEqual(x.v, y.v)
    assert.equal(a.stats.waterNL, b.stats.waterNL)
  }
})
