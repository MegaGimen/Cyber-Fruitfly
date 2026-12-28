// A read-only observer. Retain the Phase 14 horizontal dwell measure for comparison.
// Mouth contents can be swallowed *after* the final foot or lip contact.
import assert from 'node:assert/strict'
import { mealNL } from '../endocrine/hydration.mjs'

export function patchObserver(w, a, patchIndex) {
  assert.ok(w.food[patchIndex] && !w.food[patchIndex].pure)
  const pure = w.food.map((f, i) => (f.pure ? i : -1)).filter((i) => i >= 0)
  assert.ok(pure.length, 'thirst assay needs a pure water source')
  assert.equal(a.digest.volume, 0, 'start with an empty oral chamber to track provenance')
  const dishes = w.food.map((f, index) => ({
    index,
    pure: f.pure,
    firstFoot: null,
    firstLip: null,
    firstDraw: null,
    firstSwallow: null,
    footTicks: 0,
    lipTicks: 0,
    nearTicks: 0,
    longestNearTicks: 0,
    longestFootWithoutLipTicks: 0,
    longestContactWithoutDrawTicks: 0,
    maxFootOnlyBeganSec: null,
    firstExitAfterTouch: null,
    drawsNL: 0,
    swallowedNL: 0,
  }))
  const spans = dishes.map(() => ({ near: 0, feet: 0, noDraw: 0, touched: false }))
  const chamber = [new Set(), new Set()]
  const prevDraw = Array.from(a.stats.intakeBySource)
  const stats = () => [a.stats.foodNL, a.stats.waterNL]
  let prev = stats()
  const unknownNL = [0, 0]
  let dwell = 0,
    near = false,
    approach = null,
    touch = null,
    exit = null,
    revisits = 0
  let waterTouch = null,
    waterLip = null,
    firstDrink = null,
    afterExitDrink = null,
    waterTicks = 0
  let last = w.ms
  const time = () => w.ms / 1000
  function tick() {
    assert.equal(w.ms, last + 10, 'observer must run once after every step')
    const now = time()
    const feet = a.pads.last,
      lips = a.jaw.last
    const footHit = feet?.at === last ? feet.hit : []
    const lipHit = lips?.at === last ? lips.hit : []
    last = w.ms
    const patch = w.food[patchIndex]
    const inside = Math.hypot(a.x - patch.x, a.y - patch.y) <= patch.r + 3.5
    if (inside) {
      dwell++
      approach ??= now
      if (!near && exit !== null) revisits++
    } else if (near && touch !== null) exit ??= now
    near = inside
    let onWater = false
    for (const d of dishes) {
      const j = d.index
      const span = spans[j]
      const f = w.food[j]
      const nearby = Math.hypot(a.x - f.x, a.y - f.y) <= f.r + 3.5
      if (nearby) d.nearTicks++
      if (!nearby && span.near && span.touched) d.firstExitAfterTouch ??= now
      span.near = nearby ? span.near + 1 : 0
      d.longestNearTicks = Math.max(d.longestNearTicks, span.near)
      const foot = footHit.includes(j),
        lip = lipHit.includes(j)
      if (foot || lip) span.touched = true
      span.feet = foot && !lip ? span.feet + 1 : 0
      if (span.feet > d.longestFootWithoutLipTicks) {
        d.longestFootWithoutLipTicks = span.feet
        d.maxFootOnlyBeganSec = (w.ms - 10 * (span.feet - 1)) / 1000
      }
      if (foot) {
        d.firstFoot ??= now
        d.footTicks++
        if (d.pure) {
          waterTouch ??= now
          onWater = true
        }
        if (j === patchIndex) touch ??= now
      }
      if (lip) {
        d.firstLip ??= now
        d.lipTicks++
        if (d.pure) waterLip ??= now
        if (j === patchIndex) touch ??= now
      }
      const drawn = a.stats.intakeBySource[j] - prevDraw[j]
      span.noDraw = (foot || lip) && drawn === 0 ? span.noDraw + 1 : 0
      d.longestContactWithoutDrawTicks = Math.max(d.longestContactWithoutDrawTicks, span.noDraw)
      if (drawn > 0) {
        d.firstDraw ??= now
        d.drawsNL += drawn
        chamber[+d.pure].add(j)
      }
      prevDraw[j] = a.stats.intakeBySource[j]
    }
    if (onWater) waterTicks++
    const current = stats()
    for (let type = 0; type < 2; type++) {
      const delta = current[type] - prev[type]
      if (!(delta > 0)) continue
      // Only attribute a swallow to a dish when the source is unambiguous.
      if (chamber[type].size === 1) {
        const d = dishes[chamber[type].values().next().value]
        d.swallowedNL += delta
        d.firstSwallow ??= now
      } else unknownNL[type] += delta
      if (type === 1) {
        firstDrink ??= now
        if (exit !== null && now > exit) afterExitDrink ??= now
      }
    }
    prev = current
    if (a.digest.pureNL <= 1e-9) chamber[1].clear()
    if (a.digest.volume * mealNL - a.digest.pureNL <= 1e-9) chamber[0].clear()
  }
  function finish() {
    const left = dishes[patchIndex]
    const waterNL = +a.stats.waterNL.toFixed(3)
    const drank = waterNL > 0.1
    const orderedLeaveAndDrink =
      drank && touch !== null && exit !== null && touch < exit && afterExitDrink !== null
    let outcome = 'neverTouchedLeft'
    if (touch !== null) {
      if (orderedLeaveAndDrink) outcome = 'touchedLeft_left_thenDrankWater'
      else if (exit === null) outcome = 'touchedLeft_neverLeft'
      else outcome = drank ? 'touchedLeft_left_drankElsewhereInSequence' : 'touchedLeft_left_noDrink'
    }
    return {
      visitedLeft: approach !== null,
      firstLeftApproachSec: approach,
      firstLeftTouchSec: touch,
      firstLeftFootTouchSec: left.firstFoot,
      firstLeftLipTouchSec: left.firstLip,
      firstLeftLeaveAfterTouchSec: exit,
      leftRevisitCount: revisits,
      leftDwellS: dwell / 100,
      leftFootTouchS: left.footTicks / 100,
      leftLipTouchS: left.lipTicks / 100,
      leftFoodIntakeNL: +left.swallowedNL.toFixed(3),
      firstWaterTouchSec: waterTouch,
      firstWaterLipSec: waterLip,
      firstWaterDrinkSec: firstDrink,
      firstWaterDrinkAfterExitSec: afterExitDrink,
      waterTouchS: waterTicks / 100,
      waterNL,
      foodNL: +a.stats.foodNL.toFixed(3),
      drank,
      prolongedDwell: dwell >= 2500,
      prolongedFootOnlyDishes: dishes.filter((d) => d.longestFootWithoutLipTicks >= 2500).map((d) => d.index),
      prolongedContactNoDrawDishes: dishes
        .filter((d) => d.longestContactWithoutDrawTicks >= 2500)
        .map((d) => d.index),
      orderedLeaveAndDrink,
      outcome,
      patchIndex,
      pureIndices: pure,
      // Last interval may be truncated by the observation window. A bout
      // shorter than 25 s at the boundary is not evidence of a departure.
      censoredFootOnlyDishes: dishes.filter((d) => spans[d.index].feet > 0).map((d) => d.index),
      censoredContactNoDrawDishes: dishes.filter((d) => spans[d.index].noDraw > 0).map((d) => d.index),
      dishes: dishes.map((d, i) => ({
        ...d,
        finalFootOnlyTicks: spans[i].feet,
        finalContactNoDrawTicks: spans[i].noDraw,
        finalNearTicks: spans[i].near,
      })),
      unattributedFoodNL: unknownNL[0],
      unattributedPureNL: unknownNL[1],
    }
  }
  return { tick, finish }
}
