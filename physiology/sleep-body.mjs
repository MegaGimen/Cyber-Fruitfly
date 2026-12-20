// Embed a rhythm state obtained solely from prior light exposure. No motion,
// manual arousal flags or scheduled postures are written into the fly.
import { loadRuntime, createPhysical } from '../observe/world/node.mjs'
import { daytime } from './sleep.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const rt = await loadRuntime(false),
  rows = []
for (const [zt, vibration, cut] of [
  [18, 0, 'intact'],
  [18, 1, 'intact'],
  [18, 1, 'sleepTouch'],
  [2, 0, 'intact'],
]) {
  const w = createPhysical(rt, 4, 97111, { initialEnergy: 0.85, tdt: true, cut, clock: { zeitgeber: zt } })
  try {
    const a = w.flies[0],
      c = a.sleep
    // Start the light-only conditioning at dawn.
    c.phase = 0
    c.oldLight = 1
    for (let t = 0; t < 3 * 86400 + zt * 3600; t += 10) c.step(10, { light: daytime(t) }, w.cut)
    const r = { zt, vibration, cut, start: { wake: c.wake, depth: c.depth, seconds: c.quiet }, series: [] }
    for (let k = 1; k <= 500; k++) {
      w.vibration = k > 100 && k <= 400 ? vibration : 0
      w.step()
      if (k % 10 === 0)
        r.series.push([
          k,
          c.wake,
          c.quiet,
          a.brain.advance,
          a.brain.activity,
          a.x,
          a.y,
          a.z,
          a.body.stroke,
          a.e,
        ])
    }
    const blank = r.series[9]
    r.travel = Math.hypot(a.x - blank[5], a.y - blank[6])
    r.maxActivation = Math.max(...r.series.slice(10).map((x) => x[4]))
    r.wakeAtEnd = c.wake
    rows.push(r)
    console.log(zt, vibration, cut, r.start, r.travel, r.maxActivation, c.wake, c.quiet)
  } finally {
    w.rig.dispose()
  }
}
await writeFile(
  new URL('../results/life/sleep-body.json', import.meta.url),
  JSON.stringify(
    {
      dt: 0.01,
      seed: 97111,
      energy: 0.85,
      columns: ['step', 'wake', 'quietSeconds', 'advance', 'legActivity', 'x', 'y', 'z', 'stroke', 'energy'],
      rows,
    },
    null,
    2,
  ) + '\n',
)
assert.ok(rows[0].start.seconds >= 300 && rows[0].wakeAtEnd < 0.1)
assert.ok(rows[1].travel > rows[0].travel && rows[1].wakeAtEnd > 0.8)
assert.ok(rows[2].wakeAtEnd < 0.1 && rows[3].wakeAtEnd > 0.8)
