import test from 'node:test'
import assert from 'node:assert/strict'
import db from '../thirst_circuit/song_feedback.json' with { type: 'json' }
import male from '../reproduction/male.json' with { type: 'json' }
import { prepare } from '../integrated/room_catalog.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { feedbackCurrent, updateFeedback } from '../thirst_circuit/song_feedback.mjs'
import { affectsTrial } from './survival_version.mjs'
import { makeTrace } from './survival_trace.mjs'
const vec = () => new Float64Array(db.target.length)
const sum = (a) => a.reduce((s, v) => s + v, 0)
test('Incoming loads, axons, previous 89 cell pairs and both polarities', () => {
  const count = vec(),
    seen = new Set()
  let negative = 0
  for (const rows of Object.values(db.edges))
    for (const [, j, n, i] of rows) {
      assert.ok(db.cells[i] && i !== db.target[j] && n > 0)
      assert.ok(!seen.has(i + '>' + j))
      seen.add(i + '>' + j)
      count[j] += n
      if (db.cells[i][2] < 0) negative += n
    }
  assert.deepEqual([...count], db.covered)
  assert.equal(sum(db.full), 8837)
  assert.equal(sum(count), 5572)
  assert.equal(seen.size, 1280)
  assert.ok(negative > 1000)
  let prior = 0
  for (const k of ['pip', 'pmp', 'tn', 'dpr', 'vpr']) {
    const edges = male.edges[k + '>an']
    for (let h = 0; h < edges.length; h += 3) {
      const j = edges[h],
        slot = edges[h + 1],
        n = edges[h + 2]
      assert.ok(
        db.edges[k].some(([s, to, w, i]) => slot === s && j === to && n === w && male.groups[k][s] === i),
      )
      prior++
    }
  }
  assert.equal(prior, 89)
})
test('All AN to AN contacts use the old state, lesions do not rescale remaining inputs', () => {
  const w = new CandidateRoom(prepare('life'))
  const a = w.flies[0],
    e = a.reproductive.engagement
  e.an.set(db.target.map((x, i) => (i + 1) / 10))
  const parts = {},
    raw = feedbackCurrent(a, vec(), {}, null, parts),
    expected = vec()
  for (const [i, j, n] of db.edges.an) expected[j] += e.an[i] * n
  assert.deepEqual(parts.an, expected)
  const noRecurrence = feedbackCurrent(a, vec(), { anInput: 'an' })
  const removed = feedbackCurrent(a, vec(), {}, new Set(db.target.map((x) => db.cells[x][0])))
  assert.deepEqual(noRecurrence, removed)
  const prior = [...e.an]
  updateFeedback(a, {}, null, 0.01)
  for (let j = 0; j < db.target.length; j++) {
    assert.ok(Math.abs(raw[j] - noRecurrence[j] - expected[j]) < 1e-10)
    const next = Math.max(0, Math.tanh(raw[j] / db.full[j]))
    assert.ok(Math.abs(e.an[j] - (prior[j] + (1 - Math.exp(-0.01 / 0.32)) * (next - prior[j]))) < 1e-12)
  }
  const original = [...e.an]
  const bodies = new Set(db.target.filter((x) => db.cells[x][1] === 'AN08B074').map((x) => db.cells[x][0]))
  updateFeedback(a, { AN08B074: true }, null, 0.01)
  const clamped = [...e.an]
  e.an.set(original)
  updateFeedback(a, {}, bodies, 0.01)
  assert.deepEqual([...e.an], clamped)
  assert.equal(clamped.filter((v) => v === 0).length, 6)
  updateFeedback(a, { songAN: true }, null, 0.01)
  assert.equal(sum(e.an), 0)
})
test('Solitary observer is passive and measures mouth withdrawal before delayed swallowing', () => {
  const w = new CandidateRoom(prepare('pool')),
    m = {}
  const a = w.flies[0]
  const t = makeTrace(w, m)
  for (let i = 0; i < 60; i++) {
    t.before()
    w.step()
    t.after()
  }
  assert.equal(m.solitary.contactMismatch, 0)
  assert.equal(m.solitary.ticks, 60)
  assert.ok(m.solitary.sourceNL[1] > 0)
  assert.ok(Math.abs(sum(m.solitary.sourceNL) - sum(a.stats.intakeBySource)) < 1e-9)
  assert.equal(m.solitary.sourceWithDriveNL[1], 0)
  assert.equal(m.solitary.firstSpikeMs, null)
  assert.ok(m.solitary.firstWaterMs > 0)
})
test('Compatibility tag scope includes secondary neural modules and the trace, excludes published results', () => {
  for (const path of [
    'audit/survival_trace.mjs',
    'thirst_circuit/song_feedback.json',
    'thirst_circuit/engagement.mjs',
    'tools/cord/preload.mjs',
    'docs/cns/1.bin',
  ])
    assert.ok(affectsTrial(path))
  for (const path of ['essay.md', 'ping.md', 'results/audit/phase15v_late.json', 'docs/autonomous.html'])
    assert.ok(!affectsTrial(path))
})
