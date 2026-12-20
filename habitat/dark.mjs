import { Habitat } from './world.mjs'
import { integrate } from './facility.mjs'
import { writeFile } from 'node:fs/promises'
const dev = process.argv.includes('--dev'),
  revised = process.argv.includes('--revision')
const rows = [],
  seeds = dev ? [5357] : revised ? [30841, 68716, 51738, 71553] : [63517, 86921, 72373, 42911]
const duration = dev ? 36 : 100
for (const seed of seeds)
  for (const temp of [25, 27.5])
    for (const arm of ['intact', 'freeSweep']) {
      const cfg = integrate({
        seed,
        cut: { [arm]: true },
        env: { temperature: temp, humidity: 35 },
        food: [],
        flies: [{ energy: 0.39, water: 0.56 }],
      })
      const w = new Habitat(cfg),
        a = w.flies[0],
        t = a.thorax
      w.light = 0
      let roof = 0,
        hold = 0,
        high = 0,
        peak = 0,
        sample = 0,
        trace = []
      while (w.t < duration) {
        const dt = w.stepUntil(duration * 1000) * 0.001
        hold = a.z > w.limits.z - 0.001 ? hold + dt : 0
        high = Math.max(high, hold)
        if (hold) roof += dt
        peak = Math.max(peak, t.loss)
        if (w.t >= sample) {
          sample += 0.1
          trace.push(
            [w.t, a.z, a.vz, t.loss, t.force, a.body.stroke, t.air.total, a.physical.support].map(
              (x) => +x.toFixed(4),
            ),
          )
        }
      }
      const row = {
        seed,
        temp,
        arm,
        duration,
        roof,
        high,
        peak,
        touched: t.roofSeconds,
        wall: t.wallSeconds,
        air: t.air.air * 0.01,
        landed: t.landed,
        starts: t.air.total,
        maxHold: a.monitor.maxHold,
        longest: t.maxDuration,
        trace,
      }
      rows.push(row)
      console.log(
        seed,
        temp,
        arm,
        t.air.total,
        t.landed,
        ...[row.air, roof, high, peak, t.roofSeconds, t.wallSeconds, a.monitor.maxHold].map(
          (x) => +x.toFixed(2),
        ),
      )
    }
await writeFile(
  new URL(
    '../results/habitat/dark' + (revised ? '-profile' : '') + (dev ? '-dev' : '') + '.json',
    import.meta.url,
  ),
  JSON.stringify({ rows }) + '\n',
)
