import test from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom, UNIFIED_G as g, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { bristleInput, useSharedLobes } from '../thirst_circuit/labellar.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import bend from '../bristle/angle.json' with { type: 'json' }
import mouth from '../motor/oral.json' with { type: 'json' }
import { placeMouth, build } from '../labella/placement.mjs'
const rows = g.labellarRows
const bodies = rows.map((r) => r.bodyId)
const signal = { lipTouch: [1, 1], bolus: 0 }
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, a + ' vs ' + b)
test('All four MN7 and the two distinct MN8 retain non-mirrored BM_Taste projections', () => {
  assert.deepEqual(bodies, [16134, 16892, 17495, 32092])
  assert.deepEqual(
    rows.map((r) => r.afferents.reduce((s, [, w]) => s + w, 0)),
    [112, 94, 2, 3],
  )
  const q = new OralFeedback(),
    c = new UnifiedLocalCircuit()
  q.input(signal, {})
  const old = q.spread.slice()
  bristleInput(c, q, {}, null, 2.65)
  for (const { i, slot } of rows) close(c.oralReturns.touch[i] * 2.65, old[slot])
  bristleInput(c, q, { noBristleMN7: true }, null, 2.65)
  for (const r of rows) assert.equal(c.oralReturns.touch[r.i], 0)
  const ids = new Set(mouth.groups.bristle.map((j) => mouth.cells[j][0]))
  bristleInput(c, q, {}, ids, 2.65)
  assert.ok(!q.bristle.some(Boolean) && !q.spread.some(Boolean) && q.dilation === 0)
  for (const r of rows) assert.equal(c.oralReturns.touch[r.i], 0)
})
test('MN6 rotates the lobe, MN7 opens it, MN4 drives the next joint with MN9 held at rest', () => {
  const q = new OralFeedback(),
    c = new UnifiedLocalCircuit(),
    m = { lab: [0, 0] }
  const pose = () => {
    useSharedLobes(c, q, m, {})
    return { pitch: c.lobes.pitch.slice(), lab: m.lab.slice(), hinge: m.hinge }
  }
  q.input(signal, {})
  const control = pose()
  assert.deepEqual(control, { pitch: [bend.rest, bend.rest], lab: [0, 0], hinge: 0 })
  c.v[g.lipPitch[1]] = 1
  assert.deepEqual(pose(), { ...control, pitch: [bend.rest, bend.rest + bend.change] })
  c.v.fill(0)
  c.v[rows[0].i] = 1
  assert.deepEqual(pose(), { ...control, lab: [Math.tanh(0.76), 0] })
  c.v.fill(0)
  c.mn4 = 0.5
  assert.deepEqual(pose(), { ...control, hinge: Math.tanh(0.9) })
})
test('Real motor activity is shared with the mouth and the recorded pose uses exactly the contact geometry', () => {
  const w = new CandidateRoom(prepare('pool')),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  let last,
    active = false,
    contact = false
  const rig = build()
  for (let i = 0; i < 42; i++) {
    w.step()
    const q = skinPose(a)
    for (const { slot, i: j } of rows) assert.equal(a.oral.spread[slot], c.v[j])
    // The previous frame is the next physical sample. The inlet sample
    // below precedes this frame's hydraulic substeps.
    if (last) {
      assert.deepEqual(last.lipPitch, a.jaw.last.pose.lipPitch)
      close(placeMouth(last, rig).low, a.jaw.last.low)
    }
    for (let t = 0; t < 2; t++) close(q.lipPitch[t], bend.rest + bend.change * c.v[g.lipPitch[t]])
    const valve = a.jaw.last.valve
    if (valve) {
      // Check the aperture at the actual transfer and the end posture
      // separately. Only filling and compression advance during transport.
      for (const field of ['x', 'y', 'z', 'yaw', 'pump', 'hinge', 'labL', 'labR', 'abduct', 'lipPitch'])
        assert.deepEqual(q[field], valve.pose[field], field)
      const atTransfer = { ...q, gulp: valve.pose.gulp, bolus: valve.pose.bolus }
      close(placeMouth(atTransfer, rig).low, valve.low)
      close(q.gulp, a.brain.feeding.swallow)
      close(q.bolus, a.brain.feeding.fill)
    }
    active ||= q.lipPitch[0] > bend.rest
    contact ||= a.jaw.last.index >= 0
    last = q
  }
  assert.ok(active && contact && a.stats.waterNL > 0)
})
test('Silencing all four MN7 by body or type leaves contact while abolishing ingestion, without an independent spread output', () => {
  const run = (cut) => {
    const w = new CandidateRoom(prepare('pool'), { cut }),
      a = w.flies[0]
    let contact = false
    const seq = []
    for (let k = 0; k < 48; k++) {
      w.step()
      contact ||= a.jaw.last.index >= 0
      const c = a.thirstCandidate.circuit
      assert.ok(rows.every((r) => c.v[r.i] === 0 && a.oral.spread[r.slot] === 0))
      assert.equal(a.brain.mouth.open, 0)
      seq.push([c.mn9, c.mn4, ...c.lobes.pitch, a.x, a.y, a.oral.gate])
    }
    assert.ok(contact && a.stats.waterNL === 0)
    return seq
  }
  assert.deepEqual(run({ bodyIds: bodies }), run({ MN7: true }))
})
