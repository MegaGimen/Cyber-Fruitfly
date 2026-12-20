// Start with a small unmarked drop. Swap a physical stimulus at a fixed
// time. Only the external observer measures departures and site revisits.
import { Habitat, target } from './world.mjs'
import { writeFile } from 'node:fs/promises'
import { mean } from '../motor/connect.mjs'
const dev = process.argv.includes('--dev')
const seeds = dev
  ? [495, 716, 5125, 7724]
  : [64960, 95129, 85990, 32017, 10234, 63819, 44704, 77893, 60038, 84415, 58712, 18193]
export function trial(seed, kind) {
  const sense = kind === 'shift'
  const cfg = {
    seed,
    history: true,
    memory: true,
    spatial: true,
    food: [
      target(0, 0, { r: 3.2, units: kind === 'deplete' ? 0.05 : 2, molarity: 0.7, aroma: sense ? 0.9 : 0 }),
    ],
    flies: [{ energy: 0.32, water: 0.94, x: -0.8, y: 0.2, yaw: (seed * 1.931) % 6.283 }],
    cut: { [kind]: true },
    limits: { x: 89, y: 78, z: 38 },
  }
  if (kind === 'rotateBlind') cfg.cut.compassVision = true
  const w = new Habitat(cfg),
    a = w.flies[0],
    g = a.brain.searchMap,
    f = w.food[0]
  const r = {
    seed,
    kind,
    departure: null,
    return: null,
    crossings: 0,
    outside: 0,
    near: 0,
    max: 0,
    visits: [],
    series: [],
  }
  let left = false,
    sample = 0
  while (w.ms < 30000) {
    const tick = w.ms
    if (tick === 2000) {
      if (kind === 'shift') {
        f.x = 16
        f.y = seed % 2 ? 7 : -7
      } else if (kind !== 'stay' && kind !== 'deplete') {
        f.removed = f.amount
        f.amount = 0
      }
      r.initial = a.stats.foodNL
    }
    if (tick === 3600 && (kind === 'rotateBlind' || kind === 'rotate')) w.landmark += Math.PI * 0.5
    const dt = w.stepUntil(tick < 2000 ? 2000 : tick < 3600 ? 3600 : 30000) * 0.001
    const radius = Math.hypot(a.x, a.y, a.z)
    const d = Math.hypot(a.x - f.x, a.y - f.y, a.z)
    if (tick >= 2000) {
      if (radius > 7 && !left) {
        r.departure ??= w.t
        left = true
      }
      if (radius < 3.2 && left) {
        r.return ??= w.t
        left = false
        r.crossings++
        r.visits.push([w.t, a.x, a.y, a.stats.foodNL])
      }
      if (radius > 7) r.outside += dt
      if (radius < 14) r.near += dt
      r.max = Math.max(radius, r.max)
      if (kind === 'shift' && d < 3.2) r.newSite ??= w.t
      if (a.intake && d < 3.2 && w.t > 4) r.refed ??= w.t
    }
    if (w.t >= sample) {
      r.series.push(
        [w.t, a.x, a.y, a.z, g.charge, g.span, g.turn, a.stats.foodNL, a.brain.steer].map(
          (v) => +v.toFixed(4),
        ),
      )
      sample += 0.2
    }
  }
  r.stock = f.amount
  r.food = a.stats.foodNL
  r.flights = a.stats.flights
  r.error = w.maxError
  return r
}
const rows = []
const kinds = dev
  ? ['intact', 'integrator', 'compassVision', 'shift']
  : [
      'intact',
      'integrator',
      'PFNd',
      'hDeltaB',
      'PFL3',
      'compassVision',
      'rotate',
      'rotateBlind',
      'stay',
      'shift',
      'deplete',
    ]
for (const kind of kinds) {
  const subset = seeds.map((seed) => trial(seed, kind))
  rows.push(...subset)
  console.log(
    kind,
    subset.filter((x) => x.departure).length,
    subset.filter((x) => x.return).length,
    subset.filter((x) => x.refed).length,
    ...['initial', 'near', 'crossings', 'max'].map((k) => +mean(subset.map((x) => x[k])).toFixed(2)),
  )
  if (dev)
    for (const x of subset)
      console.log(
        x.seed,
        x.departure,
        x.return,
        x.crossings,
        x.flights,
        +x.max.toFixed(2),
        +x.food.toFixed(2),
        x.refed,
      )
}
await writeFile(
  new URL('../results/habitat/search' + (dev ? '-pilot' : '') + '.json', import.meta.url),
  JSON.stringify({ seeds, kinds, rows }) + '\n',
)
