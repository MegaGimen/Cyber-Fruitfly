import { writeFile } from 'node:fs/promises'
import { Habitat, target } from './world.mjs'
import { integrate } from './facility.mjs'
import { advance, culture, summary, H } from './daily.mjs'
const hours = Number(process.argv[2] ?? 24),
  seed = Number(process.argv[3] ?? 72341),
  label = process.argv[4] ?? 'pilot'
const control = process.argv[5] ?? 'normal'
let cfg = culture(seed, control)
if (process.argv.includes('--integrated')) {
  cfg = integrate(cfg)
}
if (process.argv.includes('--rich')) {
  cfg.food[1] = target(25, -11, {
    acv: 1,
    units: control === 'noFood' ? 0 : 15,
    protein: 0.7,
    channel: 1,
    molarity: 1,
    caloric: control !== 'sweetOnly',
  })
}

if (process.argv.includes('--debris')) {
  cfg.events.push(
    { at: 600, type: 'dust', load: [0.85, 0, 0.65] },
    { at: 30 * H + 120, type: 'dust', load: [0, 0.82, 0] },
  )
  cfg.events.sort((a, b) => a.at - b.at)
}
const w = new Habitat(cfg),
  trace = [],
  start = performance.now()
for (let i = 1; i <= 2 * hours && w.flies[0].alive; i++) {
  advance(w, (i * H) / 2, (s) => trace.push(s))
  const state = summary(w),
    a = state.flies[0]
  const meta = { seconds: (performance.now() - start) * 0.001, maxRSSKiB: process.resourceUsage().maxRSS }
  console.log(
    label,
    i / 2,
    ...[
      a.e,
      a.water,
      a.drinks,
      a.meals,
      a.foodNL,
      a.waterNL,
      a.asleep / H,
      a.dist,
      a.flights,
      state.steps,
      state.maxError,
      meta.seconds,
    ].map((x) => +x.toFixed(5)),
    a.death,
  )
  await writeFile(
    new URL('../results/habitat/' + label + '.json', import.meta.url),
    JSON.stringify({ cfg, meta, state, trace }) + '\n',
  )
}
