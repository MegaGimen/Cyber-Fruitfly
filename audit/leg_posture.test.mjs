import test from 'node:test'
import assert from 'node:assert/strict'
import { vector, project } from '../motor/connect.mjs'
import { Legs } from '../motor/legs.mjs'
import { strideRefHz } from '../thirst_circuit/stride.mjs'
import { bindSegmental, unbindSegmental } from '../thirst_circuit/segmental.mjs'
import { articulate, legPools, preparePosture } from '../thirst_circuit/leg_posture.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-11, x + ' differs from ' + y)
function create() {
  const l = new Legs(),
    f = { long: vector('long'), land: vector('land') }
  const a = { brain: { legs: l, wings: f }, thirstCandidate: {}, reproductive: {}, clean: { active: false } }
  bindSegmental(a)
  return { a, l, f, q: a.thirstCandidate.legPosture }
}
function activate(c, cut = {}) {
  const { a, l, f, q } = c
  preparePosture(a, cut)
  l.motor(cut)
  l.motor(cut)
  l.landingDrive(f.land)
  assert.equal(q.motorSteps, 2 * q.steps)
}
test('the existing premotor and MN populations are the only physical sources of leg extension and leaning', () => {
  const x = create(),
    { l, f, q } = x
  f.land.fill(1)
  f.long.fill(0.6)
  activate(x)
  const expected = vector('pre')
  project['land>pre'](f.land, expected, strideRefHz)
  assert.deepEqual(q.landPre, expected)
  assert.ok(q.landDirect.some((v) => v > 0) && q.postureDirect.some((v) => v > 0))
  assert.ok(l.mn.some((v) => v > 0) && l.extension.some((v) => v > 0))
  assert.ok(l.lean.some((v) => v !== 0))
  const before = [...l.extension]
  l.postureMN.fill(999)
  l.landing.fill(999)
  articulate(l, q, 60)
  assert.deepEqual([...l.extension], before)
  const y = create()
  y.f.land.fill(1)
  y.f.long.fill(0.6)
  activate(y, { legMN: true })
  assert.ok(y.q.landDirect.some((v) => v > 0))
  assert.ok(
    y.l.mn.every((v) => v === 0) && y.l.extension.every((v) => v === 0) && y.l.lean.every((v) => v === 0),
  )
  unbindSegmental(y.a)
  assert.equal(y.l.landingDrive, Legs.prototype.landingDrive)
})
test('left and right leg antagonists are read from distinct indices', () => {
  const { l, q } = create()
  for (const i of legPools.posterior[2]) l.mn[i] = 60
  for (const i of legPools.anterior[3]) l.mn[i] = 60
  for (const i of legPools.extension[2]) l.mn[i] = 30
  articulate(l, q, 60)
  articulate(l, q, 60)
  close(l.lean[0], 0.48)
  close(l.lean[1], -0.48)
  close(l.extension[2], 0.5)
  close(l.extension[3], 0)
  for (const i of legPools.flexion[2]) l.mn[i] = 30
  articulate(l, q, 60)
  close(l.extension[2], 0)
})
test('direct, indirect and long-path contacts can be ablated separately', () => {
  for (const cut of [
    {},
    { noLandingDirect: true },
    { noLandingPre: true },
    { posture: true },
    { noLegDescent: true },
  ]) {
    const c = create()
    c.f.land.fill(1)
    c.f.long.fill(0.65)
    activate(c, cut)
    const positive = (x) => x.some((v) => v > 0)
    assert.equal(positive(c.q.landPre), !(cut.noLegDescent || cut.noLandingPre))
    assert.equal(positive(c.q.landDirect), !(cut.noLegDescent || cut.noLandingDirect))
    assert.equal(positive(c.q.postureDirect), !cut.posture)
  }
})
