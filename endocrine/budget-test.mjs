// Independent transient challenges with actual oral pumping. Maintain a
// water-replete bath so dehydration cannot be confused with starvation.
import assert from 'node:assert/strict'
import { World } from './life.mjs'
import { ingest } from './feeding.mjs'
import { hydration, mealNL } from './hydration.mjs'
import { reserves } from './reserves.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { thermalBody, weather, ambient, heat } from '../observe/world/weather.mjs'
import { writeFile } from 'node:fs/promises'
const records = []
for (const kind of ['withdrawn', 'sweet', 'sugar', 'MN11', 'protein', 'exercise']) {
  const w = new World(81929, 'solo')
  w.flies = []
  const initial = kind === 'exercise' ? 0.72 : 0.003
  const a = w.addFly(0, 0, 'M', 0, initial),
    h = (a.thermal = thermalBody(a, 25))
  hydration(h, 0.94)
  const r = reserves(a),
    d = h.fluid,
    oral = new OralFeedback()
  const air = weather(ambient(), 0)
  const cut = { MN11: kind === 'MN11' }
  const record = { kind, dt: 0.01, seed: 81929, initial, trace: [], error: 0 }
  w.addFood(0, 0, 2, kind === 'protein' ? 0.7 : 0, kind === 'sweet' ? 0 : 1, 1)
  const f = w.food[0]
  a.body.vx = a.body.vy = a.body.stroke = a.body.legWork = 0
  for (let k = 1; k <= 60000 && a.alive; k++) {
    // Controlled substrate presentation, never a motor command. Short
    // post-removal window permits residual boluses to finish swallowing.
    const wet = kind !== 'withdrawn' && kind !== 'exercise' && k > 18000 && k <= 20000
    if (kind === 'exercise') {
      a.body.legWork = +(k > 20000 && k <= 40000)
      a.body.stroke = +(k > 40000)
      a.body.frequency = 218
    }
    a.physical = { support: 1 }
    heat(a, air)
    a.physical = null
    a.endocrine.secrete(a, cut)
    if (k > 17900 && k <= 20200) {
      const s = w.sense(a)
      Object.assign(s, {
        oral,
        native: 1,
        groomReflex: 0,
        lipTouch: [+wet, +wet],
        sweet: +wet,
        waterLips: [0, 0],
        waterFoot: 0,
        thirst: 0,
        biT: a.endocrine.prwIn[0],
        crop: a.digest.crop,
      })
      // No smell in this isolated mouth preparation.
      s.left = s.right = 0
      oral.input(s, cut)
      a.command = a.brain.update(s, a.h, cut)
      ingest(a, wet ? f : null)
    }
    w.expend(a)
    const error = Math.max(
      Math.abs((f.initial - f.amount) * mealNL - a.digest.waterNL - d.swallowed),
      Math.abs((f.initial - f.amount) * f.nutrition * 0.042 - a.digest.nutrient * 0.042 - d.ingestedEnergy),
      Math.abs((f.initial - f.amount) * f.protein - a.digest.protein - r.amino - r.proteinGut),
      Math.abs(r.sugar + r.glycogen + r.lipid - a.e),
      Math.abs(initial + d.ingestedEnergy - a.e - a.digest.stored - d.unstoredEnergy - d.spentEnergy),
      Math.abs(d.spentEnergy - r.walking - r.stroke - r.basal),
    )
    record.error = Math.max(record.error, error)
    assert.ok(error < 1e-7)
    if (k % 2000 === 0 || !a.alive)
      record.trace.push({
        t: k / 100,
        e: a.e,
        consumed: d.swallowed,
        stored: a.digest.stored,
        amino: r.amino,
        dh31: a.h.dh31,
      })
  }
  Object.assign(record, { alive: a.alive, budget: r })
  console.log(kind, record.alive, a.e, record.error)
  records.push(record)
}
const [none, sweet, sugar, blocked, protein, exercise] = records
assert.ok(!none.alive && !sweet.alive && !blocked.alive && sugar.alive && protein.alive)
assert.ok(sweet.trace.at(-1).consumed > 0 && blocked.trace.at(-1).consumed === 0)
assert.ok(sugar.trace.at(-1).e > sugar.initial && protein.budget.amino > 0)
assert.ok(
  exercise.budget.stroke > exercise.budget.basal &&
    exercise.budget.basal > exercise.budget.walking &&
    exercise.budget.walking > 0,
)
await writeFile(
  new URL('../results/world/refeed.json', import.meta.url),
  JSON.stringify(records, null, 2) + '\n',
)
