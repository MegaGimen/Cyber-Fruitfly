// Fixed labellar exposure, actual motor and digestive signals.
// Compare a single short sample against later pump cycles and bout duration.
import { World } from './life.mjs'
import { ingest } from './feeding.mjs'
import { hydration, internalState } from './hydration.mjs'
import { thermalBody, weather, ambient, heat } from '../observe/world/weather.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { writeFile } from 'node:fs/promises'
const rows = []
for (const start of [0.64, 0.78])
  for (const name of ['intact', 'ISN', 'isnBiT']) {
    const w = new World(617, 'solo')
    w.flies = []
    const a = w.addFly(0, 0, 'M', 0, 0.58),
      h = (a.thermal = thermalBody(a, 25))
    hydration(h, start)
    const cut = { [name]: true },
      air = weather(ambient(), 0),
      d = h.fluid,
      oral = new OralFeedback()
    w.addWater(0, 0, 5)
    const f = w.food[0]
    a.body.vx = a.body.vy = a.body.stroke = a.body.legWork = 0
    const row = {
      name,
      start,
      samples: [],
      first: null,
      last: null,
      flowTime: 0,
      pumpingTime: 0,
      extensionTime: 0,
    }
    for (let k = 1; k <= 30000; k++) {
      a.physical = {}
      heat(a, air)
      a.physical = null
      a.endocrine.secrete(a, cut)
      const s = w.sense(a)
      Object.assign(s, {
        oral,
        native: 1,
        groomReflex: 0,
        lipTouch: [1, 1],
        waterLips: [1, 1],
        waterFoot: 1,
        thirst: internalState(h, a.h.akh, cut).dry,
        biT: a.endocrine.prwIn[0],
        crop: a.digest.crop,
      })
      oral.input(s, cut)
      a.command = a.brain.update(s, a.h, cut)
      w.finish(a)
      ingest(a, f)
      if (a.intake > 0) {
        row.first ??= k
        row.last = k
        row.flowTime++
      }
      if (a.command.pump > 0.5) row.extensionTime++
      if (a.command.swallow > 0.4) row.pumpingTime++
      if (k === 80 || k % 500 === 0)
        row.samples.push({
          k,
          water: h.water,
          pure: d.pure,
          sips: a.digest.sips,
          biT: s.biT,
          mn: a.brain.mn,
          bolus: a.digest.volume,
        })
    }
    rows.push(row)
    console.log(
      start,
      name,
      row.last,
      row.flowTime,
      row.pumpingTime,
      row.extensionTime,
      row.samples[0].pure,
      d.pure,
    )
  }
await writeFile(
  new URL('../results/world/isn-duration.json', import.meta.url),
  JSON.stringify({ dt: 0.01, rows }, null, 2) + '\n',
)
