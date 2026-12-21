// Shared independent lifecycle and inventory audit for both cohorts.
import assert from 'node:assert/strict'
import { grade } from '../habitat/grades.mjs'
const eps = 1e-5,
  limit = 48 * 3600000
const { abs, min, max, round } = Math
const sum = (xs, f) => xs.reduce((v, x, i) => v + f(x, i), 0)
const close = (x, y, label) => assert.ok(abs(x - y) < eps, label + ' ' + x + ' != ' + y)
function session(xs, total) {
  let last = null,
    count = 0
  for (const r of xs) {
    assert.ok(r.nL > 0 && r.start <= r.last)
    if (last !== null) assert.ok(r.start - last >= 60 - 1e-7)
    if (r.nL >= 1) count++
    last = r.last
  }
  close(
    sum(xs, (r) => r.nL),
    total,
    'oral ledger',
  )
  return count
}
export function checkState(doc) {
  const { state: s, cfg, trace, grade: stored } = doc
  const scores = grade(s)
  assert.deepEqual(stored, scores)
  assert.ok(s.ms <= limit && s.ms > 0)
  assert.equal(s.flies.length, cfg.flies.length)
  assert.deepEqual([trace[0].second, round(trace.at(-1).second * 1000)], [0, s.ms])
  assert.equal(trace.length, Math.ceil(s.ms / 300000) + 1)
  for (let k = 0; k < trace.length; k++) {
    const sample = trace[k]
    assert.equal(round(sample.second * 1000), min(300000 * k, s.ms))
    assert.ok(sample.stock.every((q) => Number.isFinite(q) && q >= 0))
    for (let j = 0; j < s.flies.length; j++) {
      const x = sample.flies[j]
      assert.ok(Number.isFinite(x.x + x.y + x.z + x.e + x.w + x.i + x.ak + x.dist + x.consumed + x.drank))
      if (k) {
        const p = trace[k - 1].flies[j]
        assert.ok(x.consumed >= p.consumed - eps && x.drank >= p.drank - eps)
        if (!p.alive) assert.ok(!x.alive)
      }
    }
  }
  s.stock.forEach((site, i) => {
    close(site.initial, cfg.food[i].initial, 'starting volume')
    close(site.amount, trace.at(-1).stock[i], 'end volume')
    const draw = (site.initial - site.amount - (site.removed ?? 0)) * 150
    close(
      draw,
      sum(s.flies, (a) => a.intakeBySource[i]),
      'site withdrawal',
    )
    if (draw > eps) assert.ok(s.flies.some((a) => a.firstDraw[i] != null && a.contacts > 0))
  })
  const summaries = []
  for (const [j, a] of s.flies.entries()) {
    const g = scores[j],
      m = a.monitor
    const stop = a.failedAt ?? s.ms / 1000
    close(a.e, a.budget.sugar + a.budget.glycogen + a.budget.lipid, 'reserves')
    close(a.fluid.spentEnergy, a.budget.basal + a.budget.stroke + a.budget.walking, 'energy expenditure')
    close(a.fluid.pure, a.waterNL, 'independent water')
    close(a.water, trace.at(-1).flies[j].w, 'body water')
    close(a.e, trace.at(-1).flies[j].e, 'stored energy')
    const mouth = sum(a.intakeBySource, (x) => x) - a.foodNL - a.waterNL
    assert.ok(mouth >= -eps && mouth <= 150 / 102 + eps)
    const meals = session(a.foodMeals, a.foodNL),
      drinks = session(a.waterMeals, a.waterNL)
    assert.equal(meals, a.meals)
    assert.equal(drinks, a.drinks)
    if (cfg.control === 'noFood' || cfg.control === 'sweetOnly')
      close(a.fluid.ingestedEnergy, 0, 'negative control')
    if (cfg.control === 'noWater') close(a.waterNL, 0, 'independent water absent')
    if (cfg.control === 'noFood') close(a.foodNL, 0, 'food absent')
    assert.equal(a.alive, a.death == null)
    if (a.alive) assert.equal(s.ms, limit)
    else assert.ok(a.failedAt != null && a.failedAt <= s.ms / 1000 + eps)
    // Recompute eligibility in terms of the event table, independently of
    // the stored success flag. After a death the other body can keep moving.
    const e = m.eventTimes.map((v, n) => {
      const end = min(stop, m.eventTimes[n + 1]?.at ?? s.ms / 1000)
      const inSpan = (t) => t != null && t >= v.at && t < end
      return {
        time: v.at / 3600,
        type: v.type,
        moved: inSpan(v.firstMove),
        shade: v.exposed > 0,
        sip: inSpan(v.tookWater) || inSpan(v.tookFood),
      }
    })
    const success =
      a.alive &&
      s.ms === limit &&
      meals >= 2 &&
      drinks >= 2 &&
      s.maxError < eps &&
      a.budget.basal > 0 &&
      a.fluid.spentEnergy > 0 &&
      m.maxHold < 60 &&
      m.jammed < 60 &&
      a.asleep > 0 &&
      m.firstSit != null &&
      m.firstWake > m.firstSit &&
      e.some((x) => x.time >= 24 && ['remove', 'move'].includes(x.type) && x.moved && x.sip) &&
      e.some((x) => x.type === 'shadow' && x.shade && x.moved)
    assert.equal(success, g.success)
    summaries.push({
      id: doc.id,
      index: j,
      control: cfg.control,
      layout: cfg.layout,
      seed: cfg.seed,
      success,
      errors: g.errors,
      terminal: a.death,
      elapsed: stop / 3600,
      meals,
      drinks,
      foodNL: a.foodNL,
      waterNL: a.waterNL,
      flights: a.flights,
      air: a.motor.air,
      repeat: a.motor.repeat,
      landings: a.motor.landings,
      longest: a.motor.longest,
      slowed: a.motor.slowing,
      walls: a.motor.wallSeconds,
      roof: a.motor.roofSeconds,
      sleep: a.asleep / 3600,
      wake: m.firstWake,
      quiet: m.longestQuiet,
      maxHold: m.maxHold,
      stuck: m.jammed,
      minWater: m.minWater,
      energy: a.e,
      water: a.water,
      spent: a.fluid.spentEnergy,
      stroke: a.budget.stroke,
      entry: m.firstAir,
      events: g.interventions,
    })
  }
  return summaries
}
