import assert from 'node:assert/strict'
import test from 'node:test'
import { patchObserver } from './patch_events.mjs'

function trial() {
  // Pure water deliberately on the left; two juice sources. Index 2 is the tested patch.
  const w = { ms: 0, food: [-10, 10, 0].map((x, i) => ({ x, y: 0, r: 1, pure: i === 0 })) }
  const a = {
    x: 0,
    y: 0,
    pads: {},
    jaw: {},
    digest: { volume: 0, pureNL: 0 },
    stats: { foodNL: 0, waterNL: 0, intakeBySource: [0, 0, 0] },
  }
  const rec = patchObserver(w, a, 2)
  function take(x, { foot = -1, lip = -1, draw = 0, gulp = 0, at = w.ms } = {}) {
    a.x = x
    a.pads.last = { at, hit: [foot, -1, -1, -1] }
    a.jaw.last = lip >= 0 ? { at, hit: [-1, lip] } : null
    if (draw > 0) {
      a.stats.intakeBySource[lip] += draw
      a.digest.pureNL += draw
    }
    a.stats.waterNL += gulp
    a.digest.pureNL -= gulp
    w.ms += 10
    rec.tick()
  }
  return { take, finish: rec.finish }
}

test('a fly-over, stale hit and touch on a different dish do not count', () => {
  const { take, finish } = trial()
  take(0)
  take(0, { foot: 2, at: 0 })
  take(10, { foot: 1, lip: 1 })
  take(-10, { lip: 0, draw: 1, gulp: 1 })
  const r = finish()
  assert.equal(r.visitedLeft, true)
  assert.equal(r.outcome, 'neverTouchedLeft')
  assert.equal(r.drank, true)
  assert.equal(r.firstWaterTouchSec, null)
  assert.equal(r.firstWaterLipSec, 0.04)
})
test('left contact followed by exit, water draw, then swallowing off the dish', () => {
  const { take, finish } = trial()
  take(0, { foot: 2 })
  take(6)
  take(-10, { foot: 0, lip: 0, draw: 2 })
  take(-4, { gulp: 2 })
  const r = finish()
  assert.equal(r.firstLeftFootTouchSec, 0.01)
  assert.equal(r.firstLeftLeaveAfterTouchSec, 0.02)
  assert.equal(r.firstWaterTouchSec, 0.03)
  assert.equal(r.firstWaterDrinkSec, 0.04)
  assert.equal(r.dishes[0].swallowedNL, 2)
  assert.equal(r.orderedLeaveAndDrink, true)
})
test('a drink before contact is not a successful departure', () => {
  const { take, finish } = trial()
  take(-10, { lip: 0, draw: 2, gulp: 2 })
  take(0, { lip: 2 })
  take(8)
  const r = finish()
  assert.equal(r.firstLeftFootTouchSec, null)
  assert.equal(r.firstLeftTouchSec, 0.02)
  assert.equal(r.orderedLeaveAndDrink, false)
  assert.equal(r.drank, true)
})
test('dwell and drinking can both occur; a revisit does not erase the first exit', () => {
  const { take, finish } = trial()
  for (let i = 0; i < 2500; i++) take(0, { foot: 2 })
  take(8)
  take(0)
  take(7)
  take(-10, { lip: 0, draw: 2, gulp: 2 })
  const r = finish()
  assert.equal(r.prolongedDwell, true)
  assert.equal(r.orderedLeaveAndDrink, true)
  assert.equal(r.leftRevisitCount, 1)
  assert.equal(r.firstLeftLeaveAfterTouchSec, 25.01)
})
test('a stalled foot on a different, right-hand dish cannot be hidden by the left-patch summary', () => {
  const { take, finish } = trial()
  for (let i = 0; i < 2500; i++) take(10, { foot: 1 })
  take(10, { lip: 1 })
  take(-10, { foot: 0 })
  const r = finish()
  assert.equal(r.leftDwellS, 0)
  assert.equal(r.prolongedDwell, false)
  assert.deepEqual(r.prolongedFootOnlyDishes, [1])
  assert.deepEqual(r.prolongedContactNoDrawDishes, [1])
  assert.equal(r.dishes[1].maxFootOnlyBeganSec, 0.01)
  assert.equal(r.dishes[1].longestFootWithoutLipTicks, 2500)
  assert.equal(r.dishes[1].longestContactWithoutDrawTicks, 2501)
  assert.equal(r.dishes[1].firstExitAfterTouch, 25.02)
})
test('separate foot visits do not form one continuous bout', () => {
  const { take, finish } = trial()
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2000; i++) take(10, { foot: 1 })
    take(0)
  }
  const r = finish()
  assert.equal(r.dishes[1].footTicks, 4000)
  assert.equal(r.dishes[1].longestFootWithoutLipTicks, 2000)
  assert.deepEqual(r.prolongedFootOnlyDishes, [])
})
test('report a right-censored interval separately, with the exact 25 second boundary', () => {
  const { take, finish } = trial()
  for (let i = 0; i < 2493; i++) take(10, { foot: 1 })
  const pending = finish()
  assert.deepEqual(pending.prolongedFootOnlyDishes, [])
  assert.deepEqual(pending.censoredFootOnlyDishes, [1])
  assert.deepEqual(pending.censoredContactNoDrawDishes, [1])
  assert.equal(pending.dishes[1].finalFootOnlyTicks, 2493)
  for (let i = 0; i < 7; i++) take(10, { foot: 1 })
  assert.deepEqual(finish().prolongedFootOnlyDishes, [1])
  take(10, { lip: 1 })
  const contacted = finish()
  assert.deepEqual(contacted.censoredFootOnlyDishes, [])
  assert.deepEqual(contacted.censoredContactNoDrawDishes, [1])
  assert.equal(contacted.dishes[1].finalContactNoDrawTicks, 2501)
  take(6)
  assert.deepEqual(finish().censoredContactNoDrawDishes, [])
  assert.equal(pending.dishes[1].longestFootWithoutLipTicks, 2493)
})
