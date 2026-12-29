import test from 'node:test'
import assert from 'node:assert/strict'
import m from '../thirst_circuit/wing_afferents.json' with { type: 'json' }
import jump from '../motor/jump-map.json' with { type: 'json' }
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { diskLab } from '../radial/disk.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import {
  wingTerminals,
  senseWings,
  wingProjection,
  extraLoad,
  addedAfferents,
  addReceptorCounts,
} from '../thirst_circuit/wing_afferents.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, x + ' differs from ' + y)
const sum = (v) => v.reduce((s, x) => s + x, 0)
const drive = { wingCS: [0.37, 0.83] }
function project(q, key, cut = {}) {
  const v = new Float64Array(m.targets[key].length),
    open = v.slice(),
    part = v.slice()
  wingProjection(q, key, v, cut, 1, open, part)
  return { v, open, part }
}
test('Receptor eligibility spans both roots; upper is a subset of raise with every contact delivered once', () => {
  assert.equal(m.archived, 178)
  assert.equal(m.cells.length, 218)
  assert.equal(addedAfferents.length, 40)
  assert.equal(new Set(m.cells.map((r) => r[1])).size, 218)
  assert.equal(new Set(m.cells.map((r) => r[0])).size, 218)
  assert.equal(addedAfferents.filter((r) => r[3] === 0).length, 19)
  const seen = new Set()
  let all = 0
  for (const [key, rows] of Object.entries(m.edges)) {
    const counts = new Uint32Array(m.targets[key].length)
    for (let k = 0; k < rows.length; k += 3) {
      const target = rows[k],
        src = rows[k + 1],
        w = rows[k + 2]
      const i = m.cells[src][0],
        j = m.targets[key][target]
      const token = i + '/' + j
      assert.ok(src >= m.archived && !seen.has(token) && w > 0)
      seen.add(token)
      all += w
      counts[target] += w
    }
    assert.deepEqual(counts, extraLoad(key))
    assert.equal(sum(counts), m.loads[key])
    const incoming = { [key]: new Float64Array(counts.length).fill(1) }
    addReceptorCounts(incoming, [key])
    close(sum(incoming[key]), counts.length + sum(counts))
  }
  assert.equal(seen.size, 1744)
  assert.equal(all, 16644)
  assert.deepEqual(m.targets.upper, jump.groups.upper)
  assert.equal(m.loads.upper, 164)
  assert.equal(m.loads.psi, 191)
  assert.equal(m.overlapWithExternalProbe.length, 26)
})
test('All missing projections match signed per-axon sums with fixed side, body and modality removal', () => {
  const q = wingTerminals()
  for (const cut of [
    {},
    { extraLeft: true },
    { extraRight: true },
    { bodyIds: new Set([801533]) },
    { SNpp30: true },
    { priorWingSet: true },
    { missingWingOff: true },
    { wingCS: true },
  ]) {
    senseWings(q, drive, cut, cut.bodyIds)
    for (const [key, rows] of Object.entries(m.edges)) {
      const { v, open, part } = project(q, key, cut)
      const ref = new Float64Array(v.length),
        magnitude = ref.slice()
      for (let k = 0; k < rows.length; k += 3) {
        const [, body, type, side, sign] = m.cells[rows[k + 1]]
        if (
          cut.priorWingSet ||
          cut.missingWingOff ||
          cut.wingCS ||
          cut.bodyIds?.has(body) ||
          cut[type] ||
          (side === 0 && cut.extraLeft) ||
          (side === 1 && cut.extraRight)
        )
          continue
        const x = rows[k + 2] * drive.wingCS[side] * sign
        ref[rows[k]] += x
        magnitude[rows[k]] += Math.abs(x)
      }
      for (let j = 0; j < v.length; j++) {
        close(v[j], ref[j])
        close(part[j], ref[j])
        close(open[j], magnitude[j])
      }
    }
  }
})
test('The restored right SNpp30 projection is anatomically asymmetric and a passive wing gives no residual drive', () => {
  const q = wingTerminals()
  const f = { wingCS: [1, 1] }
  senseWings(q, f, {}, null)
  const active = project(q, 'upper').v
  senseWings(q, f, {}, new Set([801533]))
  const cut = project(q, 'upper').v
  assert.deepEqual(
    [...active].map((v, i) => v - cut[i]),
    [29, 8, 50, 33],
  )
  const map = [2, 0, 3, 1],
    reordered = new Float64Array(4)
  wingProjection(q, 'upper', reordered, {}, 1 / 230, null, null, map)
  for (const [k, j] of map.entries()) close(reordered[j], cut[k] / 230)
  senseWings(q, { wingCS: [0, 0] }, {}, null)
  assert.equal(sum(project(q, 'upper').v), 0)
  assert.equal(sum(q.release), 0)
})
test('Natural optical start and its 40 additional afferents survive a mid-flight restart', () => {
  const make = () => ({ w: new CandidateRoom(diskLab({ rv: 20 })) })
  const x = make()
  const a = x.w.flies[0],
    q = a.thirstCandidate.wingPower
  for (let k = 0; k < 76; k++) x.w.step()
  assert.equal(q.wingTerminals.steps, q.integrations)
  assert.equal(q.wingTerminals.steps, 76)
  assert.ok(q.wingTerminals.active && sum(q.wingTerminals.release) > 0)
  const y = restoreCandidate(saveCandidate(x, 'wing-compartment'), make, 'wing-compartment')
  for (let k = 0; k < 16; k++) {
    x.w.step()
    y.w.step()
    const b = y.w.flies[0]
    assert.deepEqual(q.wingTerminals, b.thirstCandidate.wingPower.wingTerminals)
    assert.deepEqual(a.brain.environment.flight.upper, b.brain.environment.flight.upper)
    assert.deepEqual(a.brain.wings.ifm, b.brain.wings.ifm)
    assert.deepEqual([a.body.stroke, a.z, a.yaw], [b.body.stroke, b.z, b.yaw])
  }
})
