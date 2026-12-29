import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { diskLab } from '../radial/disk.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { hingeContribution, hingeCensus, newHinge } from '../thirst_circuit/axillary_live.mjs'
import d from '../thirst_circuit/axillary_owners.json' with { type: 'json' }
import graph from '../thirst_circuit/axillary.json' with { type: 'json' }
import local from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
const make = (cut = {}) => ({ w: new CandidateRoom(diskLab({ rv: 20 }), { cut }) })
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' vs ' + b)
test('Only 212 new interneurons, four MNs and 26 existing landing cells share third axillary input', () => {
  assert.deepEqual(hingeCensus, { private: 216, shared: 26, unsharedPairs: 12992, sharedInputPairs: 159 })
  assert.equal(d.reusedPairs, 2125)
  assert.equal(
    Object.values(d.reused).reduce((s, v) => s + v, 0),
    14280,
  )
  const active = new Set(local.groups.local)
  const seen = new Set()
  const x = newHinge()
  x.active = true
  for (const [pre, slot, i, body, n] of d.shared) {
    assert.ok(active.has(i) && !seen.has(i))
    seen.add(i)
    assert.equal(i, graph.groups.pre[pre])
    assert.equal(i, local.groups.local[slot])
    assert.equal(body, local.cells[i][0])
    close(hingeContribution(x, slot, 0.25), 0.25)
    x.extra[slot] = -3
    x.opened[slot] = 7
    close(hingeContribution(x, slot, 0.25), (0.25 * n - 3) / (n + 7))
  }
  for (const t of ['iii1', 'iii3']) assert.ok(!graph.groups[t].some((k) => active.has(k)))
})
test('No duplicate integration during a visual launch. All 26 shared slots and newly measured terminals resume exactly.', () => {
  const first = make()
  const advance = (w) => {
    w.step()
    const a = w.flies[0],
      q = a.thirstCandidate.wingPower,
      x = q.hinge
    assert.equal(q.integrations, x.intervals)
    for (const [pre, slot] of d.shared) assert.equal(x.rate.pre[pre], q.feedback.cells[slot])
    return {
      m: q.feedback.cells,
      pre: x.rate.pre,
      mn: [...x.rate.iii1, ...x.rate.iii3],
      f: a.body.stroke,
      spikes: [...a.brain.wings.power.spikes],
    }
  }
  for (let j = 0; j < 48; j++) advance(first.w)
  const saved = saveCandidate(first, 'iii-active')
  const second = restoreCandidate(saved, () => make(), 'iii-active')
  for (let j = 0; j < 26; j++) {
    const x = advance(first.w)
    assert.ok(x.mn.every((v) => v > 0 && v <= 1))
    assert.deepEqual(x, advance(second.w))
  }
  assert.ok(first.w.flies[0].stats.flights > 0)
})
test('Body-ID silencing of motor targets cannot remove their partner or change an upstream wing signal', () => {
  const actual = graph.groups.iii1.map((i) => graph.cells[i][0])
  const sample = (cut) => {
    const { w } = make(cut)
    const seq = []
    for (let j = 0; j < 43; j++) {
      w.step()
      const a = w.flies[0],
        q = a.thirstCandidate.wingPower
      seq.push({
        left: q.hinge.rate.iii1[0],
        right: q.hinge.rate.iii1[1],
        alt: [...q.hinge.rate.iii3],
        stroke: a.body.stroke,
        flight: a.stats.flights,
      })
    }
    return seq
  }
  const a = sample({}),
    b = sample({ bodyIds: [actual[0]] })
  assert.ok(a.at(-1).left > 0 && b.at(-1).right > 0)
  assert.deepEqual(
    b,
    a.map((x) => ({ ...x, left: 0 })),
  )
})
