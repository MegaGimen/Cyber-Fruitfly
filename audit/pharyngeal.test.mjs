import test from 'node:test'
import assert from 'node:assert/strict'
import graph from '../thirst_circuit/pharyngeal.json' with { type: 'json' }
import old from '../visceral/female.json' with { type: 'json' }
import pump from '../endocrine/feeding.json' with { type: 'json' }
import { Feeding, gut } from '../endocrine/feeding.mjs'
import { Aqueous } from '../visceral/path.mjs'
import { attachPharyngeal, unbindPharyngeal } from '../thirst_circuit/pharyngeal.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
const { groups: g, cells } = graph
const close = (x, y) => assert.ok(Math.abs(x - y) < 2e-12, String(x) + ' vs ' + y)
const rig = () => {
  const feeding = new Feeding(),
    a = { brain: { feeding }, digest: gut() }
  feeding.aqueous = new Aqueous(a.digest)
  attachPharyngeal({ cut: {} }, a)
  return { b: feeding, p: feeding.aqueous, a }
}
test('Every covered v783 endpoint has one owner, including the former water relay buried among sweet GRNs', () => {
  const all = cells.map((c) => c[0])
  assert.equal(new Set(all).size, 140)
  const relays = new Set(g.relay.map((k) => all[k]))
  assert.equal(relays.size, 120)
  for (const id of Object.values(pump.female).flat()) assert.ok(!relays.has(id))
  const list = old.groups.bridge.map((k) => old.cells[k][0])
  assert.deepEqual(
    list.filter((id) => !relays.has(id)),
    ['720575940658442625'],
  )
  assert.equal(g.sugar.filter((k) => all[k] === '720575940658442625').length, 1)
  const overlaps = new Set(graph.afferent.filter(([i]) => i < 6).map(([, j]) => j))
  const shared = new Set(graph.afferent.filter(([i, j]) => i >= 6 && overlaps.has(j)).map(([, j]) => j))
  assert.deepEqual(shared, new Set(graph.checks.shared))
  assert.equal(shared.size, 56)
  const edges = graph.afferent.concat(graph.sensory, graph.output, graph.inPump)
  assert.equal(new Set(edges.map(([i, j]) => i + '>' + j)).size, edges.length)
  assert.equal(
    graph.inPump.reduce((n, a) => n + a[2], 0),
    21,
  )
  for (const [i, j, n] of edges) assert.ok(n > 0 && n <= cells[j][3] && cells[i][0] !== cells[j][0])
})
// Independent traversal indexed by the actual root identities. Include
// the historical primary current once, separately from relay currents.
function reference(water, primary, cut) {
  const x = Array(cells.length).fill(0),
    add = Array(cells.length).fill(0)
  for (const k of [...g.water, ...g.sugar]) {
    if (cut.taste || cut[cells[k][1]] || (k < 6 ? cut.phGwater : cut.phSugar)) continue
    x[k] = k < 6 ? water : primary[k - 6]
  }
  if (!cut.phNoCollaterals) for (const [i, j, w] of graph.sensory) add[j] += (x[i] * w) / cells[j][3]
  for (const k of [...g.water, ...g.sugar]) {
    if (!cut.taste && !cut[cells[k][1]] && !(k < 6 ? cut.phGwater : cut.phSugar))
      x[k] = Math.min(1, x[k] + add[k])
  }
  if (!cut.phRelay) for (const [i, j, w] of graph.afferent) x[j] += (x[i] * w) / cells[j][3]
  for (const i of g.relay) {
    if (cut.phShared && graph.checks.shared.includes(i)) x[i] = 0
    x[i] = Math.tanh(x[i])
  }
  for (const [i, j, w] of graph.output) {
    const s =
      { acetylcholine: 1, gaba: -1, glutamate: cut.phGluInhibit ? -1 : cut.phGluExcite ? 1 : 0 }[
        cells[i][2]
      ] ?? 0
    x[j] += (s * w * x[i]) / cells[j][3]
  }
  if (!cut.phDirect) for (const [i, j, w] of graph.inPump) x[j] += (w * x[i]) / 36
  if (cut.phIN1) for (const j of g.IN1) x[j] = 0
  if (cut.phCEM) for (const j of g.CEM) x[j] = 0
  return x
}
test('Simultaneous graded water and sugar input agrees with independent per-contact reconstruction, including all cuts', () => {
  const { p, b } = rig()
  assert.equal(p.sweet, b.pharynx)
  for (const vals of [
    [0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0],
    [0, 0, 0, 0, 0.2],
    [0, 1, 1, 1, 1],
    [0.13, 0.11, 0.12, 0.5, 0.29],
    [0.4, 0.6, 0.6, 0.6, 0.6],
  ]) {
    const [water, ...sugar] = vals
    for (const key of [
      '',
      'phNoCollaterals',
      'phShared',
      'phGwater',
      'phSugar',
      'taste',
      'phDirect',
      'phIN1',
      'phCEM',
      'phRelay',
      'PhG1a',
      'PhG1b',
      'PhG3',
      'PhG4',
      'phGluExcite',
      'phGluInhibit',
    ]) {
      const cut = key ? { [key]: true } : {}
      b.pharynx.set(sugar)
      const v = [...p.signal(water, cut)]
      for (const [i, j, w] of graph.inPump) v[j - 130] += (sugar[i - 6] * w) / 36
      const r = reference(water, sugar, cut)
      for (const [k, value] of v.entries()) close(value, r[k + 130])
      for (const [k, value] of p.release.entries()) close(value, r[k])
      for (const [k, value] of p.relay.entries()) close(value, r[k + 10])
      assert.deepEqual(Array.from(b.pharynx), sugar)
    }
  }
  b.pharynx.fill(0)
  assert.ok(p.signal(0, {}).every((x) => x === 0))
  assert.ok(p.relay.every((x) => x === 0))
})
test('Shared membrane current affects the original IN1 and CEM. A source cut silences its terminals without erasing oral contents.', () => {
  const { a, p, b } = rig()
  const s = { bolus: 0.75, tasteBolus: 0.5, ingestedSugar: 0 }
  const relax = (_a, x) => x
  b.advance(s, 0, {}, relax)
  assert.ok(b.in1.some((x) => x > 0))
  assert.ok(p.relay.some((x) => x > 0))
  assert.equal(p.sweet, b.pharynx)
  assert.ok(p.sweet.every((v) => v === 0.375))
  const pristine = rig()
  pristine.b.advance(s, 0, { phSugar: true }, relax)
  assert.ok(pristine.b.in1.every((v) => v < 1e-12))
  assert.ok(pristine.p.release.every((v) => v === 0))
  assert.ok(pristine.p.sweet.every((v) => v === 0.375))
  assert.equal(s.tasteBolus, 0.5)
  unbindPharyngeal(a)
  assert.equal(b.advance, Feeding.prototype.advance)
  attachPharyngeal({ cut: {} }, a)
  assert.equal(p.sweet, b.pharynx)
})
test('The new organ survives a checkpoint with active taste; the old filling and assignment remain reproducible', () => {
  const make = () => ({ w: new CandidateRoom(prepare('dropHalf')) })
  const ref = new CandidateRoom(prepare('dropHalf'), { cut: { priorPharynx: true } })
  assert.equal(ref.flies[0].brain.feeding.aqueous.relay.length, 84)
  const x = make()
  let ms = 0
  const p = x.w.flies[0].brain.feeding.aqueous
  while (ms < 1800 && !p.relay.some((x) => x > 0)) {
    x.w.step()
    ms = x.w.ms
  }
  assert.ok(p.relay.some((x) => x > 0))
  const y = restoreCandidate(saveCandidate(x, 'shared-oral'), make, 'shared-oral')
  const a = y.w.flies[0],
    probe = a.brain.feeding.aqueous
  assert.equal(probe.sweet, a.brain.feeding.pharynx)
  assert.equal(probe.digest, a.digest)
  assert.notEqual(probe.sweet, p.sweet)
  for (let i = 0; i < 24; i++) {
    x.w.step()
    y.w.step()
    assert.deepEqual(p.output, probe.output)
    assert.deepEqual(p.relay, probe.relay)
    assert.deepEqual(x.w.flies[0].digest, a.digest)
  }
})
