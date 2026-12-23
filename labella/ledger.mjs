import { shape } from '../meniscus/cap.mjs'
// A read-only audit of both sampling instants and liquid bookkeeping.
import assert from 'node:assert/strict'
import { build, placeMouth } from './placement.mjs'
import { contacts, sensorLevel } from './wet.mjs'
import { permeable } from './room.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
export class IntakeLedger {
  constructor(w) {
    this.rig = build()
    this.stock = w.food.map((f) => ({ ...f }))
    this.observed = w.flies.map((a) => a.stats.intakeBySource.slice())
    this.current = w.flies.map((a) => a.stats.foodNL + a.stats.waterNL)
    this.data = w.flies.map(() => ({
      frames: 0,
      flow: 0,
      touch: 0,
      lastContact: null,
      initial: null,
      later: 0,
      drawn: 0,
      sugar: 0,
      water: 0,
      swallowed: 0,
      after: 0,
      maxGap: null,
      first: null,
    }))
    this.error = 0
  }
  compare(v, k) {
    const err = Math.abs(v - k)
    this.error = Math.max(this.error, err)
    assert.ok(err < 1e-5, [v, k])
  }
  tick(w) {
    for (const [i, a] of w.flies.entries()) {
      const q = a.jaw?.last,
        d = this.data[i]
      const sensed = q && q.at === w.ms - 10
      const subtotal = a.stats.foodNL + a.stats.waterNL,
        swallow = subtotal - this.current[i]
      this.current[i] = subtotal
      assert.ok(swallow >= -1e-10)
      d.swallowed += swallow
      d.frames++
      if (sensed && q.hit.some((n) => n >= 0)) {
        d.touch++
        d.lastContact = w.ms
        d.initial ??= w.ms
      }
      let fresh = 0
      for (const [j, x] of a.stats.intakeBySource.entries()) {
        const z = x - this.observed[i][j]
        this.observed[i][j] = x
        if (!z) continue
        fresh += z
        assert.ok(z > 0 && sensed && q.index === j && q.valve?.at === w.ms && permeable(q, q.valve))
        const f = this.stock[j]
        if (f.pure) d.water += z
        else d.sugar += z
        const low = []
        const ceiling = f.drop ? shape(f).h : sensorLevel
        for (const t of [q, q.valve]) {
          const p = placeMouth(t.pose, this.rig)
          assert.equal(t.low, p.low)
          const got = contacts(p, this.stock)
          assert.ok(got.includes(j) && t.hit.includes(j) && p.low <= ceiling + 1e-12)
          low.push(p.low)
          d.maxGap = Math.max(d.maxGap ?? -Infinity, p.low - ceiling)
        }
        d.first ??= { at: w.ms, source: j, low, amount: z, opening: [q.valve.pose.labL, q.valve.pose.labR] }
        d.flow++
        f.amount -= z / mealNL
        assert.ok(f.amount >= -1e-8)
      }
      if (swallow > 0 && !fresh) d.later += swallow
      if (swallow > 0 && (!sensed || q.index < 0)) d.after += swallow
      d.drawn += fresh
      this.compare(d.drawn, subtotal + a.digest.volume * mealNL)
      this.compare(d.water, a.stats.waterNL + a.digest.pureNL)
    }
    for (const [j, f] of this.stock.entries()) {
      this.compare((f.amount - w.food[j].amount) * mealNL, 0)
      f.amount = w.food[j].amount
    }
  }
  finish() {
    return { subjects: this.data, maxError: this.error }
  }
}
