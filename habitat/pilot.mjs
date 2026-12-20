import { writeFile } from 'node:fs/promises'
import { Habitat } from './world.mjs'
import { advance, culture, summary, H } from './daily.mjs'
const hours = Number(process.argv[2] ?? 24),
  seed = Number(process.argv[3] ?? 72341),
  label = process.argv[4] ?? 'pilot'
const cfg = culture(seed)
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
