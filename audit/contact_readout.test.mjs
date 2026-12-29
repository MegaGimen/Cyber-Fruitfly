import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateObservation } from '../thirst_circuit/candidate.mjs'
import { contactReadout } from '../thirst_circuit/contact_readout.mjs'
import bristle from '../motor/oral.json' with { type: 'json' }
import bend from '../bristle/angle.json' with { type: 'json' }
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, [x, y].join(' vs '))
for (const key of ['pool', 'dropSip', 'dropHalf']) {
  test('Liquid, motor poses, input currents and the selected replay tick agree in ' + key, () => {
    const v = new CandidateObservation(key)
    const w = v.w,
      a = w.flies[0],
      c = a.thirstCandidate.circuit
    const initial = v.frame.flies[0].contactCells
    assert.ok(initial.length === 18 && initial.every((x) => x === 0))
    const amount = () => w.food.reduce((s, f) => s + 150 * f.amount, 0)
    let last = amount(),
      mouth = 0,
      past = 0,
      sample = null,
      contact = false,
      drank = false,
      drawOnly = false
    for (let i = 0; i < 182; i++) {
      v.next()
      const frame = v.frame.flies[0],
        q = frame.contactCells
      assert.equal(q.length, 18)
      assert.ok(q.every(Number.isFinite))
      const total = a.stats.foodNL + a.stats.waterNL
      const dose = last - amount()
      near(q[4], dose)
      near(q[5], total - past)
      near(q[6], mouth + q[4] - q[5])
      near(q[6], frame.tractCells[1])
      near(q[17], frame.oralCells[13])
      near(q[12], 0.5 * (frame.oralCells[8] + frame.oralCells[9]))
      near(q[14], ((frame.pose.lipPitch[0] + frame.pose.lipPitch[1]) / 2 - bend.rest) / bend.change)
      near(q[7], Math.max(...a.oral.pharynx))
      assert.deepEqual(q.slice(2, 4), [...a.stimulus.lipTouch])
      for (let j = 0; j < 2; j++)
        near(
          q[j],
          bristle.groups.bristle.reduce(
            (s, k, t) => s + Number(c.shafts.hz[t] > 0 && bristle.cells[k][2] === j + 1),
            0,
          ),
        )
      for (const [j, k] of ['GNG054', 'GNG252', 'GNG094', 'GNG108'].entries()) {
        const p = c.g.nodes.flatMap((n, k0) => (n.type === k ? [c.v[k0]] : []))
        near(q[8 + j], p.reduce((s, x) => x + s, 0) / p.length)
      }
      assert.ok(dose < 1e-9 || q[2] || q[3])
      contact ||= !!(q[2] || q[3])
      drank ||= q[5] > 0
      drawOnly ||= q[4] > 0 && q[5] === 0
      if (!sample && q[5] > 0) sample = { xs: q.slice(), at: v.current }
      last = amount()
      past = total
      mouth = q[6]
    }
    assert.ok(contact && drank && drawOnly && sample)
    const now = w.ms
    v.seek(sample.at - 1)
    v.next()
    assert.equal(v.current, sample.at)
    assert.equal(w.ms, now)
    assert.deepEqual(v.frame.flies[0].contactCells, sample.xs)
    assert.deepEqual(initial, new Array(18).fill(0))
    assert.notStrictEqual(v.frame.flies[0].contactCells, contactReadout(a, w.ms))
  })
}
