// Immobilized male, fixed liquid contact. Compare responses to a stationary
// female and the same visual expansion. Nothing here sets a muscle command.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { World } from './life.mjs'
import { thermalBody, ambient, weather, heat } from '../observe/world/weather.mjs'
import { hydration, internalState } from './hydration.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { ingest } from './feeding.mjs'
const records = []
for (const pure of [true, false])
  for (const [e, water] of [
    [0.29, 0.94],
    [0.87, 0.64],
    [0.87, 0.94],
  ])
    for (const label of ['intact', 'P1', 'isnBiT', 'shadow']) {
      const w = new World(48979, 'solo')
      w.flies = []
      const a = w.addFly(0, 0, 'M', 0, e),
        h = (a.thermal = thermalBody(a, 25))
      w.addFly(5, 2, 'F', Math.PI)
      const air = weather(ambient(), 0)
      hydration(h, water)
      if (pure) w.addWater(0, 0)
      else w.addFood(0, 0, 3, 0, 1, 1)
      const f = w.food[0],
        cut = { [label]: true },
        oral = new OralFeedback()
      a.body.vx = a.body.vy = a.body.legWork = a.body.stroke = 0
      const r = {
        e,
        water,
        pure,
        label,
        firstSip: null,
        firstWing: null,
        overlap: 0,
        wing: 0,
        peakP1: 0,
        peakAlarm: 0,
        total: 0,
        threatNL: 0,
      }
      for (let k = 1; k <= 300; k++) {
        if (k === 151 && label === 'shadow') w.loom(5, 0)
        w.t += 0.01
        if (w.threat && w.t - w.threat.start > 0.36) w.threat = null
        a.physical = { support: 1 }
        heat(a, air)
        a.physical = null
        a.endocrine.secrete(a, cut)
        const s = w.sense(a)
        Object.assign(s, {
          oral,
          native: 1,
          groomReflex: 0,
          lipTouch: [1, 1],
          waterLips: [+pure, +pure],
          waterFoot: +pure,
          thirst: internalState(h, a.h.akh, cut).dry,
          biT: a.endocrine.prwIn[0],
          crop: a.digest.crop,
        })
        oral.input(s, cut)
        a.command = a.brain.update(s, a.h, cut)
        w.finish(a)
        const before = h.fluid.swallowed
        ingest(a, f)
        if (a.intake > 0) r.firstSip ??= k
        if (a.command.wing > 0.2) {
          r.firstWing ??= k
          r.wing++
          if (a.intake > 0) r.overlap++
        }
        if (k > 150 && k <= 186) r.threatNL += h.fluid.swallowed - before
        r.peakP1 = Math.max(r.peakP1, a.brain.P1)
        r.peakAlarm = Math.max(r.peakAlarm, a.brain.alarm)
      }
      r.total = h.fluid.swallowed
      assert.ok(Number.isFinite(r.total + r.peakP1 + r.peakAlarm))
      records.push(r)
      console.log(
        pure,
        e,
        water,
        label,
        r.firstSip,
        r.firstWing,
        r.overlap,
        +r.total.toFixed(2),
        +r.threatNL.toFixed(2),
        +r.peakP1.toFixed(2),
      )
    }
await writeFile(
  new URL('../results/world/conflict.json', import.meta.url),
  JSON.stringify({ dt: 0.01, steps: 300, records }, null, 2) + '\n',
)
