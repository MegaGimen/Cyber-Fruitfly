import test from 'node:test'
import assert from 'node:assert/strict'
import {
  landingState,
  landingInterneurons,
  receiveLanding,
  armInput,
  relayInput,
  finishLanding,
} from '../thirst_circuit/landing_ensemble.mjs'
import db from '../thirst_circuit/landing_ensemble.json' with { type: 'json' }
import motor from '../motor/projections.json' with { type: 'json' }
import wing from '../thirst_circuit/wing_power.json' with { type: 'json' }
import court from '../thirst_circuit/engagement.json' with { type: 'json' }
import { jointState } from '../thirst_circuit/leg_posture.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' ' + y)
function sample(male, opts = {}) {
  const f = {
    expanding: new Float64Array(motor.groups.loom.length),
    land: new Float64Array(4),
    buf: { land: new Float64Array(4) },
  }
  const q = landingState(),
    m = { descent: q, relay: new Float64Array(wing.groups.relay.length) }
  const z = male ? { arm: new Float64Array(court.groups.arm.length), trace: { arm: [0, 0] } } : null
  const a = { thirstCandidate: { wingPower: m }, reproductive: { engagement: z ? { terminal: z } : null } }
  const joint = jointState()
  const step = (cut = opts) => {
    receiveLanding(a, f, cut)
    landingInterneurons(a, f, cut)
    finishLanding(a, cut, joint)
  }
  return { f, q, m, z, a, joint, step }
}
const sum = (values) => values.reduce((a, b) => a + b, 0)
test('exact group identities, including five DNg06 cells and group-specific signed leg targets', () => {
  const groups = Object.values(db.convergence)
  assert.equal(groups.length, 5)
  assert.equal(sum(groups.flatMap((row) => Object.values(row))), 8445)
  for (const row of groups) assert.equal(Object.keys(row).length, 7)
  assert.deepEqual(
    db.cells.filter((c) => c.type === 'DNg06').map((c) => c.group),
    new Array(5).fill(19871),
  )
  assert.equal(
    sum(db.edges.core.map((e) => e[2])) + db.represented['wing/land>relay'] + db.represented['court/asp>arm'],
    8445,
  )
  for (const cell of db.cells) {
    assert.equal(cell.sign, cell.type === 'IN12B018' ? -1 : 1)
    assert.equal(cell.nt, cell.sign > 0 ? 1 : 2)
  }
  for (const group of [800898, 802944, 802751]) {
    const seg = [800898, 802944, 802751].indexOf(group)
    const legs = new Set(
      db.edges.legMN
        .filter(([i]) => db.cells[i].group === group)
        .map(([, j]) => motor.cells[motor.groups.legMN[j]][5]),
    )
    assert.deepEqual([...legs], [seg])
  }
})
test('LPLC4 can recruit DNp47 through PS058 without a direct afferent', () => {
  for (const cut of [{}, { PS058: true }, { LPLC4: true }, { blind: true }, { noPS058Output: true }]) {
    const { f, q, step } = sample(true)
    f.expanding.fill(1)
    step(cut)
    const selected = db.cells.flatMap((x, i) => (x.type === 'DNp47' ? [i] : []))
    for (const j of selected) {
      close(q.eye[j], 0)
      assert.equal(q.rate[j] > 0, !Object.keys(cut).length)
    }
    if (!Object.keys(cut).length) close(sum(q.eye), 5913)
  }
})
test('male arm and wing relays have only one active owner. Female has no aSP22 terminal.', () => {
  for (const sex of [true, false]) {
    const { f, q, m, z, joint, step } = sample(sex)
    if (z) {
      z.arm.fill(0.25)
      z.trace.arm = [0.4, 0.8]
    }
    m.relay.fill(0.35)
    f.expanding.fill(0.5)
    f.land.fill(0.3)
    step()
    for (const [j, c] of db.cells.entries()) {
      const [name, i] = c.owner
      if (name === 'asp') close(q.rate[j], z ? z.trace.arm[i] : 0)
      if (name === 'land') close(q.rate[j], f.land[i])
      if (name === 'relay') {
        close(q.rate[j], 0.35)
        assert.ok(relayInput(q, i, 0) > 0)
      }
      if (name === 'arm' && sex) {
        close(q.rate[j], 0.25)
        assert.ok(armInput(q, i, 0) > 0)
      }
      if (name === 'arm' && !sex) assert.ok(q.rate[j] > 0)
    }
    const expected = new Float64Array(motor.groups.legMN.length)
    for (const [src, dst, count] of [...db.edges.legMN, ...(sex ? [] : db.edges.femaleMN)])
      expected[dst] += q.rate[src] * count * joint.reference * db.cells[src].sign
    for (const [i, x] of expected.entries()) close(x, joint.landDirect[i])
    assert.ok(expected.some((x) => x < 0) && expected.some((x) => x > 0))
    assert.equal(q.steps, q.cycles)
  }
})
test('aSP22 terminal trace enters the leg network without synthesizing visual input', () => {
  for (const removed of [false, true]) {
    const { q, z, joint, step } = sample(true)
    z.trace.arm = [1, 1]
    step({ noAspLanding: removed })
    close(sum(q.eye), 0)
    close(sum(q.descending), removed ? 0 : 1439 - 475)
    assert.equal(
      joint.landDirect.some((x) => x !== 0),
      !removed,
    )
  }
})
