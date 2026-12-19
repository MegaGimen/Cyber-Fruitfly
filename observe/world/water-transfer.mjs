// Additional layouts. Closest approaches are diagnostics only.
import { loadRuntime, createPhysical } from './node.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const rt = await loadRuntime(false),
  rows = []
const follow = process.argv.includes('--follow')
const cases = follow
  ? [
      [23, 0.85, -1, 36437, 'hygro'],
      [23, 0.85, -1, 36437, 'hygroOpponent'],
      ...[53681, 65273].flatMap((seed) =>
        [1, -1].flatMap((mirror) => ['intact', 'hygro'].map((cut) => [23, 0.85, mirror, seed, cut])),
      ),
    ]
  : [
      [22, 0.58, 1],
      [23, 0.32, 1],
      [23, 0.32, -1],
      [23, 0.85, 1],
      [23, 0.85, -1],
    ]
for (const [id, energy, mirror, seed = 36437, cut = 'intact'] of cases) {
  const w = createPhysical(rt, id, seed, {
    cut,
    initialEnergy: energy,
    tdt: true,
    customize(w) {
      for (const f of w.food) f.y *= mirror
    },
  })
  const a = w.flies[0],
    h = a.thermal,
    d = h.fluid
  const r = {
    id,
    energy,
    mirror,
    seed,
    cut,
    tdt: true,
    whole: false,
    dt: 0.01,
    steps: 300,
    minXY: Infinity,
    firstAir: null,
    foot: 0,
    lip: 0,
    sweet: 0,
    path: [],
  }
  try {
    for (let k = 1; k <= r.steps; k++) {
      w.step()
      const s = a.physical.stimulus,
        p = w.food.at(-1)
      r.minXY = Math.min(r.minXY, Math.hypot(a.x - p.x, a.y - p.y))
      r.foot += +(s.waterFoot > 0)
      r.lip += +s.waterLips.some(Boolean)
      r.sweet += +(s.sweet > 0)
      if (a.z > 1) r.firstAir ??= k
      if (k % 10 === 0)
        r.path.push([k, a.x, a.y, a.z, ...s.humidity, a.brain.environment.turn].map((x) => +x.toFixed(4)))
      assert.ok(
        Math.abs(energy + d.ingestedEnergy - a.digest.stored - a.e - d.unstoredEnergy - d.spentEnergy) < 1e-8,
      )
    }
    rows.push({ ...r, ...d })
    console.log(seed, cut, id, energy, mirror, r.minXY, r.foot, r.lip, r.sweet, d.pure, r.firstAir)
  } finally {
    w.rig.dispose()
  }
}
await writeFile(
  new URL('../../results/world/water-transfer' + (follow ? '-follow' : '') + '.json', import.meta.url),
  JSON.stringify(rows, null, 2) + '\n',
)
