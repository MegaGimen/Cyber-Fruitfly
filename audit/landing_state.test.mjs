import test from 'node:test'
import assert from 'node:assert/strict'
import {
  landingSignals,
  landingVision,
  landingModulation,
  bath07,
  rest07,
  rest10,
  flightMV,
} from '../thirst_circuit/landing_state.mjs'
import { receiveLanding, landingState } from '../thirst_circuit/landing_ensemble.mjs'
import data from '../thirst_circuit/landing_state.json' with { type: 'json' }
import ensemble from '../thirst_circuit/landing_ensemble.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
import launch from '../motor/initiation.json' with { type: 'json' }
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { diskLab } from '../radial/disk.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
const close = (x, y, tol = 2e-12) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < tol, x + ' vs ' + y)
const sum = (x) => x.reduce((a, b) => a + b, 0)
const state = () => {
  const q = landingSignals()
  const p = {
    oct: new Float64Array(launch.groups.oct.length),
    drive: new Float64Array(motor.groups.drive.length),
    boost: new Float64Array(motor.groups.boost.length),
  }
  const step = (cut = {}) => landingModulation(q, p.oct, p.drive, p.boost, cut)
  return { q, p, step }
}
test('Complete direct inputs, no duplicate pair across active and anatomical comparison branches', () => {
  const pairs = data.input.concat(data.crossed)
  assert.equal(pairs.length, 34)
  assert.equal(new Set(pairs.map((v) => v.slice(4, 6).join('/'))).size, 34)
  for (const [group, i, j, n, id, post, body, name] of pairs) {
    const table = group === 'oct' ? launch : motor
    assert.equal(table.groups[group][i], id)
    assert.equal(motor.groups.land[j], post)
    assert.equal(table.cells[id][0], body)
    assert.equal(table.cells[id][1], name)
    assert.ok(n > 0)
  }
  const totals = (rows) => [0, 1, 2, 3].map((j) => sum(rows.filter((v) => v[2] === j).map((v) => v[3])))
  assert.deepEqual(totals(data.input), [8, 6, 11, 14])
  assert.deepEqual(totals(data.crossed), [0, 1, 18, 9])
})
test('Acutely raising OA has no effect on DNp10. Central drive has the complementary effect at fixed visual input.', () => {
  const { q, p, step } = state()
  step()
  assert.deepEqual([...q.gain], [rest07, rest07, rest10, rest10])
  close(sum(q.baseline), 0)
  step({ landingBath: true })
  for (const j of [0, 1]) {
    close(q.gain[j], bath07)
    assert.ok(q.gain[j] > rest07 * 2 && q.gain[j] < 1)
    close(q.gain[j + 2], rest10)
  }
  p.drive.fill(1)
  p.boost.fill(1)
  step()
  for (const j of [0, 1]) {
    close(q.gain[j], rest07)
    close(q.baseline[j], 0)
    close(q.gain[j + 2], 1)
    close(q.baseline[j + 2], flightMV)
    assert.ok(flightMV > 2 && flightMV < 4)
  }
  p.oct.fill(1)
  step()
  const both = [...q.gain]
  step({ noLandingCopy: true, noLandingOA: true })
  assert.deepEqual([...q.gain], [rest07, rest07, rest10, rest10])
  step()
  assert.deepEqual([...q.gain], both)
})
test('One depleted input removes precisely its measured share from the appropriate DN, without renormalization', () => {
  const { q, p, step } = state()
  for (const b of Object.values(p)) b.fill(0.7)
  for (const key of new Set(data.input.map((r) => r[6]))) {
    step({ bodyIds: [key] })
    for (let j = 0; j < 4; j++) {
      const rows = data.input.filter((r) => r[2] === j)
      const all = sum(rows.map((v) => v[3]))
      const excised = sum(rows.filter((v) => v[6] === key).map((v) => v[3]))
      close(q.exposure[j], (0.7 * (all - excised)) / all)
    }
  }
})
test('Visual projections alone are modulated, independent of recorded stroke or unrelated muscle and tactile inputs', () => {
  const { q, p } = state()
  const m = { landingState: q, descent: landingState() }
  const a = { brain: { environment: { flight: { oct: p.oct } } }, thirstCandidate: { wingPower: m } }
  const f = {
    drive: p.drive,
    boost: p.boost,
    expanding: new Float64Array(motor.groups.loom.length),
    buf: { land: new Float64Array(4) },
  }
  function step(cut = {}, stroke = 0, initial = landingState()) {
    // Every comparison starts from the same PS058 membrane history.
    // The initial unmatched version integrated that visual input twice.
    m.descent = initial
    assert.ok(landingVision(a, f, { lower: 0, stroke }, cut))
    const nonvisual = [-0.31, -0.38, -0.1, 0.03]
    for (let j = 0; j < 4; j++) f.buf.land[j] += nonvisual[j]
    receiveLanding(a, f, cut)
    for (let j = 0; j < 4; j++) {
      const i = ensemble.cells.findIndex((c) => c.owner[0] === 'land' && c.owner[1] === j)
      const merged = (m.descent.eye[i] + m.descent.intermediate[i]) * q.gain[j]
      const load = ensemble.cells[i].load
      close(m.descent.input[i], merged)
      close(f.buf.land[j], ((q.adjusted[j] + nonvisual[j]) * load + merged) / (load + Math.abs(merged)))
    }
    return [...f.buf.land]
  }
  p.oct.fill(0.4)
  p.drive.fill(0.8)
  p.boost.fill(0.55)
  assert.deepEqual(step(), [-0.31, -0.38, -0.1, 0.03])
  assert.equal(sum(q.adjusted), 0)
  f.expanding.fill(0.55)
  const normal = step()
  assert.deepEqual(normal, step({}, 1.4))
  assert.notDeepEqual(normal, step({ noLandingCopy: true }))
  assert.notDeepEqual(normal, step({ noLandingOA: true }))
  assert.deepEqual(normal, step())
  const first = landingState(),
    second = landingState()
  for (let j = 0; j < 30; j++) {
    f.expanding.fill((j % 7) / 7)
    const r = step({}, 0, first)
    assert.deepEqual(r, step({}, 1.4, second))
    assert.deepEqual(first.rate, second.rate)
  }
  assert.equal(landingVision(a, f, {}, { strokeLanding: true }), false)
})
test('A live flying preparation resumes its pre-movement feedback and landing leg commands exactly', () => {
  const make = () => ({ w: new CandidateRoom(diskLab({ rv: 20 })) })
  const base = make()
  for (let j = 0; j < 65; j++) base.w.step()
  const x = base.w.flies[0]
  const q = x.thirstCandidate.wingPower.landingState
  assert.ok(q.steps > 0 && q.baseline[2] > 0)
  const other = restoreCandidate(saveCandidate(base, 'flight-signal'), make, 'flight-signal')
  for (let j = 0; j < 22; j++) {
    base.w.step()
    other.w.step()
    const y = other.w.flies[0]
    assert.deepEqual(q, y.thirstCandidate.wingPower.landingState)
    assert.deepEqual(x.brain.wings.land, y.brain.wings.land)
    assert.deepEqual(x.brain.legs.mn, y.brain.legs.mn)
    assert.deepEqual([x.x, x.y, x.z, x.yaw], [y.x, y.y, y.z, y.yaw])
  }
})
