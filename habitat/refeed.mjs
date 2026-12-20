// Nutritional vs sweet, the same ongoing physics and sensory pathways.
// No food is added, removed or relocated after release.
import { writeFile } from 'node:fs/promises'
import { Habitat, target } from './world.mjs'
import { integrate } from './facility.mjs'
import { summary, sample } from './daily.mjs'
const dev = process.argv.includes('--dev'),
  full = process.argv.includes('--full')
const duration = full ? 36000 : dev ? 1800 : 3600
const rows = [],
  seeds = dev ? [375] : full ? [95410] : [72769, 49504, 67133]
const arms = full ? ['retained'] : ['limited', 'sweetOnly', 'retained']
for (const seed of seeds)
  for (const arm of arms) {
    const caloric = arm !== 'sweetOnly',
      side = seed % 2 ? 1 : -1
    const cfg = integrate({
      seed,
      food: [
        target(-12, 0, { units: arm === 'retained' ? 10 : 0.6, acv: 1, molarity: 1, caloric }),
        target(6, -side * 8, { units: 18, acv: 1, channel: 1, molarity: 1, protein: 0.7, caloric }),
        target(7, side * 13, { water: true }),
      ],
      flies: [{ x: -12.7, y: 0, yaw: 0, energy: 0.4, water: 0.9 }],
      boxes: [{ left: -3, right: -1, top: 2, bottom: -2, height: 5 }],
      env: { temperature: 25, humidity: 52 },
    })
    const w = new Habitat(cfg),
      a = w.flies[0],
      trace = [],
      start = performance.now()
    const r = { seed, arm, duration, cfg, trace, depleted: null, secondDraw: null, secondSip: null }
    let tick = 0,
      lower = 0,
      avg = 0
    while (w.t < duration && a.alive) {
      w.stepUntil(duration * 1000)
      if (w.food[0].amount <= 1e-12 && r.depleted === null) {
        r.depleted = w.t
        lower = a.stats.foodNL + a.digest.volume * 150
      }
      if (a.stats.intakeBySource[1] > 1 && r.secondDraw === null) r.secondDraw = w.t
      if (r.secondDraw !== null && a.stats.foodNL > lower + 1 && a.intake > 0 && r.secondSip === null)
        r.secondSip = w.t
      if (tick <= w.t) {
        const {
          flies: [x],
          stock,
        } = sample(w)
        trace.push(
          [
            w.t,
            x.e,
            x.w,
            x.ak,
            x.i,
            x.crop,
            x.hunger,
            x.consumed,
            x.drank,
            ...stock,
            x.x,
            x.y,
            x.z,
            x.awake,
          ].map((y) => +y.toFixed(6)),
        )
        tick += w.t < 90 ? 1 : w.t < 900 ? 10 : 60
      }
    }
    r.seconds = (performance.now() - start) / 1000
    r.peakKiB = process.resourceUsage().maxRSS
    r.state = summary(w)
    console.log(
      seed,
      arm,
      w.t,
      r.depleted,
      r.secondSip,
      ...[
        a.e,
        a.thermal.water,
        a.stats.foodNL,
        a.stats.waterNL,
        a.monitor.jammed,
        ...a.stats.intakeBySource,
        r.seconds,
      ].map((x) => +x.toFixed(4)),
    )
    rows.push(r)
    await writeFile(
      new URL('../results/habitat/refeed' + (dev ? '-dev' : full ? '-long' : '') + '.json', import.meta.url),
      JSON.stringify({
        seeds,
        arms,
        columns: [
          'time',
          'energy',
          'water',
          'AKH',
          'insulin',
          'crop',
          'hunger',
          'foodNL',
          'pureNL',
          'near',
          'far',
          'waterLeft',
          'x',
          'y',
          'z',
          'wake',
        ],
        rows,
      }) + '\n',
    )
  }
