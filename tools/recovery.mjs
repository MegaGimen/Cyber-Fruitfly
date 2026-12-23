import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fatalWater } from '../physiology/vital.mjs'
import { checkState } from './verify_life.mjs'
const base = new URL('../results/', import.meta.url)
const equal = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, [a, b])
const day = 86400
const capacity = 650
// The original post-hoc analysis and the independent third batch share
// the same read-only calculation, including thresholds and attribution.
export async function recovery(batch, entry) {
  const reports = []
  const data = await readFile(new URL(batch + '/' + entry.id + '.json', base))
  assert.equal(createHash('sha256').update(data).digest('hex'), entry.sha256)
  const r = JSON.parse(data),
    state = r.final ?? r.state
  assert.equal(r.id, entry.id)
  assert.equal(r.status, 'finished')
  const checked = checkState({ ...r, state })
  const foods = r.cfg.food.filter((f) => !f.pure)
  assert.ok(
    foods.every((f) => f.waterFraction === foods[0].waterFraction && f.nutrition === foods[0].nutrition),
  )
  const fraction = foods[0].waterFraction
  assert.equal(foods[0].nutrition > 0, r.cfg.control !== 'sweetOnly')
  for (const a of checked) {
    const j = a.index,
      initial = r.cfg.flies[j],
      body = state.flies[j],
      f = body.fluid
    const daily = Array.from({ length: 2 }, () => ({
      water: 0,
      energy: 0,
      foodWater: 0,
      pure: 0,
      firstWater: null,
      firstEnergy: null,
    }))
    for (let i = 1; i < r.trace.length; i++) {
      const u = r.trace[i - 1],
        v = r.trace[i],
        p = u.flies[j],
        q = v.flies[j]
      const n = Math.floor(u.second / day)
      assert.ok(v.second <= (n + 1) * day)
      const m = daily[n],
        food = q.consumed - p.consumed,
        pure = q.drank - p.drank
      m.foodWater += food * fraction
      m.pure += pure
      if (food * fraction + pure >= 1 && (q.w - p.w) * capacity >= 1) {
        m.water++
        m.firstWater ??= v.second
      }
      if (foods[0].nutrition > 0 && food >= 1 && q.e > p.e) {
        m.energy++
        m.firstEnergy ??= v.second
      }
    }
    equal(daily[0].pure + daily[1].pure, f.pure)
    equal(f.swallowed, f.pure + daily[0].foodWater + daily[1].foodWater)
    equal(f.swallowed, f.gut + f.absorbed)
    equal(f.absorbed - f.evaporated - f.overflow, capacity * (a.water - initial.water))
    const errors = a.errors.filter((k) => k !== 'waterSessions')
    const demand = {
      basal: body.budget.basal,
      startingEnergy: initial.energy,
      evaporated: f.evaporated,
      usableWater: capacity * (initial.water - fatalWater),
    }
    if (demand.basal <= initial.energy) errors.push('energyChallenge')
    if (f.evaporated <= demand.usableWater) errors.push('waterChallenge')
    if (!daily.every((m) => m.water)) errors.push('waterRecovery')
    if (!daily.every((m) => m.energy)) errors.push('energyRecovery')
    if (a.minWater <= fatalWater || a.water <= fatalWater) errors.push('waterFloor')
    if (a.energy <= 0) errors.push('depleted')
    const pass = !errors.length
    if (a.terminal || ['noFood', 'sweetOnly'].includes(a.control)) assert.ok(!pass)
    reports.push({
      batch,
      id: a.id,
      fly: j + 1,
      layout: a.layout,
      control: a.control,
      alive: !a.terminal,
      drinks: a.drinks,
      old: a.success,
      originalErrors: a.errors,
      pass,
      errors,
      minWater: a.minWater,
      water: a.water,
      energy: a.energy,
      demand,
      daily,
    })
  }
  return reports
}
