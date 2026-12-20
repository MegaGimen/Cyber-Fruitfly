// Same unmarked drop as the accelerated assay, same moving fly
// throughout one trial. No walls, landmarks, or apparatus are moved
// except in the specifically declared landmark intervention.
import { createPhysical, loadRuntime } from './node.mjs'
import { writeFile } from 'node:fs/promises'
const { hypot, PI, max, abs } = Math
const dev = process.argv.includes('--dev')
const rt = await loadRuntime(false)
const rows = []
const seeds = dev ? [101] : [5281, 24833, 67902, 19213, 57066, 31752]
const arms = dev ? ['intact', 'integrator'] : ['intact', 'integrator', 'compassVision', 'rotate']
const steps = dev ? 1200 : 1700
for (const seed of seeds) {
  for (const arm of arms) {
    const w = createPhysical(rt, 1, seed, {
      tdt: true,
      initialEnergy: 0.32,
      initialWater: 0.94,
      frontAdapt: true,
      history: true,
      spatial: true,
      customize(w) {
        w.cut.staticOdor = true
        w.cut[arm] = true
        const a = w.flies[0]
        Object.assign(w.food[0], { x: a.x + 0.8, y: a.y, r: 3.2, emit: false })
      },
    })
    const a = w.flies[0],
      p = a.physical,
      g = a.brain.searchMap,
      f = w.food[0]
    let r = {
      seed,
      arm,
      steps,
      departure: null,
      return: null,
      returns: 0,
      outside: 0,
      near: 0,
      max: 0,
      peak: 0,
      air: 0,
      series: [],
    }
    let out = false
    try {
      for (let k = 1; k <= steps; k++) {
        if (k === 201) {
          r.initial = a.foodIntake * 150
          f.amount = 0
        }
        if (k === 361 && arm === 'rotate') w.landmark += PI / 2
        w.step()
        const d = hypot(a.x - f.x, a.y - f.y, a.z)
        if (k > 200) {
          if (!out && d > 7) {
            out = true
            r.departure ??= w.t
          }
          if (out && d < 3.2) {
            out = false
            r.returns++
            r.return ??= w.t
          }
          if (d > 7) r.outside += 0.01
          if (d < 14) r.near += 0.01
          r.max = max(r.max, d)
          r.peak = max(r.peak, p.thZ)
          r.air += 0.01 * +p.airborne
        }
        if (k % 10 === 0)
          r.series.push(
            [
              k,
              a.x - f.x,
              a.y - f.y,
              a.z,
              d,
              g.charge,
              g.span,
              g.turn,
              a.foodIntake * 150,
              a.brain.steer,
              a.brain.pn,
            ].map((v) => +v.toFixed(5)),
          )
      }
      rows.push(r)
      console.log(
        seed,
        arm,
        r.initial.toFixed(2),
        r.departure,
        r.return,
        r.returns,
        r.max.toFixed(2),
        r.air.toFixed(2),
      )
    } finally {
      w.rig.dispose()
    }
    await writeFile(
      new URL('../../results/life/return' + (dev ? '-probe' : '') + '.json', import.meta.url),
      JSON.stringify({ seeds, arms, steps, rows }) + '\n',
    )
  }
}
