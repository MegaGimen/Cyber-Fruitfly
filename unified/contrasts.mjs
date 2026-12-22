import './native_node.mjs'
// Offline paired perturbations, never imported by the room.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
const records = []
for (const seed of [4119, 105821, 271723, 891211]) {
  for (const [id, arm] of [
    ['hungry', 'frozen'],
    ['orchard', 'P1'],
    ['thirst', 'ppk28'],
  ]) {
    const base = setup(id)
    const run = () => {
      const w = new Community({ ...base, seed })
      if (run.cut)
        for (const s of [w.cut, w.dark, ...w.flies.map((a) => a.brain.wings.noContrast)]) s[arm] = true
      return w
    }
    const x = run()
    run.cut = true
    const y = run()
    const rows = []
    let first = null,
      peak = 0
    for (let i = 0; i < 1200; i++) {
      const pair = []
      for (const w of [x, y]) {
        w.step()
        const a = w.flies[0],
          b = a.brain
        pair.push([
          a.x,
          a.y,
          a.z,
          a.stats.foodNL,
          a.stats.waterNL,
          a.memory.writes,
          a.memory.signed,
          b.P1,
          a.muscle.song,
          a.socialPressure,
          b.mn,
          a.thorax.air.total,
          b.olf,
          b.hunger,
        ])
        assert.ok(pair.at(-1).every(Number.isFinite) && w.maxError < 1e-5)
      }
      const d = Math.hypot(...pair[0].slice(0, 3).map((u, k) => u - pair[1][k]))
      peak = Math.max(peak, d)
      if (d > 0.01) first ??= x.t
      if (i % 10 === 9) rows.push(pair.map((g) => g.map((v) => +v.toFixed(7))))
    }
    const stats = [x, y].map((w) => {
      const a = w.flies[0]
      return {
        food: a.stats.foodNL,
        water: a.stats.waterNL,
        writes: a.memory.writes,
        changes: a.memory.mb.changes().reduce((n, c) => n + c.n, 0),
        song: Math.max(...rows.map((z) => z[+(w === y)][8])),
        seal: w.links[0].seal.first,
      }
    })
    console.log(
      seed,
      id,
      arm,
      first,
      peak,
      stats.map((r) => [r.food, r.water, r.changes, r.song, r.seal]),
    )
    records.push({ seed, id, arm, first, peak, stats, rows })
  }
}
await writeFile(
  new URL('../results/unified/contrasts.json', import.meta.url),
  JSON.stringify({
    columns: 'x y z food water writes recall P1 song pressure mn flights olf hunger'.split(' '),
    recordingMs: 100,
    records,
  }) + '\n',
)
