// Frozen short-window comparisons against the articulated reference runs.
// Geometry and seeds are taken from the original assay protocols.
import { integrate } from './facility.mjs'
import { Habitat, target } from './world.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const read = async (name) =>
  JSON.parse(await readFile(new URL('../results/world/' + name + '.json', import.meta.url)))
const rich = process.argv.includes('--integrated')
const results = []
for (const key of ['water', 'resource-study', 'vinegar-study']) {
  const ref = await read(key)
  for (const x of ref.rows) {
    const cfg = {
      seed: x.seed,
      flies: [{ energy: x.energy, water: x.initialWater ?? x.water }],
      cut: { [x.cut]: true },
    }
    const single = key === 'water' || x.condition === 'water'
    const water = target(key === 'water' ? x.x : single ? 0 : -2, (x.side ?? 0) * 6, {
      water: true,
      units: 3.4,
    })
    const sugar = target(-2, -6 * (x.side ?? 1), {
      molarity: (0.042 * 4.1) / (342.3 * 150e-9 * 16500),
      protein: 0.7,
      acv: +(key === 'vinegar-study'),
      units: 3.4,
    })
    // Same dilute fluid assumption as the reference for this comparison only.
    sugar.waterFraction = 1
    cfg.food = single ? [water] : [sugar, water]
    const w = new Habitat(rich ? integrate(cfg) : cfg)
    w.run(x.steps * 0.01)
    const a = w.flies[0],
      r = a.stats
    const row = {
      key,
      condition: x.condition ?? (x.x === -11 ? 'near' : 'front'),
      seed: x.seed,
      cut: x.cut,
      side: x.side ?? 0,
      heldOut: x.heldOut ?? false,
      energy: x.energy,
      water: cfg.flies[0].water,
      steps: x.steps,
      waterRef: x.drankNL ?? x.waterNL,
      waterNL: r.waterNL,
      foodRef: x.foodNL ?? 0,
      foodNL: r.foodNL,
      timeRef:
        (x.first ?? x.firstWater ?? x.firstFood) ? (x.first ?? x.firstWater ?? x.firstFood) * 0.01 : null,
      burnRef: x.basal !== undefined ? x.basal + x.walking + x.stroke : x.energy - x.endEnergy,
      locomotionRef: x.basal !== undefined ? x.walking + x.stroke : null,
      burned: a.thermal.fluid.spentEnergy,
      locomotion: a.reserves.walking + a.reserves.stroke,
      turning: a.y,
      concentration: a.stimulus.humidity,
      flight: a.stats.flights,
      first: r.firstWater ?? r.firstFood ?? null,
      endE: a.e,
      refE: x.endEnergy ?? null,
      maxError: w.maxError,
    }
    results.push(row)
  }
}
const summary = []
for (const group of new Set(results.map((r) => [r.key, r.condition, r.cut, r.water].join('/')))) {
  let subset = results.filter((r) => [r.key, r.condition, r.cut, r.water].join('/') === group)
  const mean = (k) => subset.reduce((t, x) => t + x[k], 0) / subset.length
  const hits = (k) => subset.filter((x) => x[k] > 1e-9).length
  const count = subset.length
  const record = {
    group,
    count,
    reference: [hits('waterRef'), hits('foodRef')],
    reduced: [hits('waterNL'), hits('foodNL')],
    meanWater: [mean('waterRef'), mean('waterNL')],
    burn: [mean('burnRef'), mean('burned')],
    turnSigns: subset.filter((x) => x.side && x.turning * x.side > 0).length,
    meanFood: [mean('foodRef'), mean('foodNL')],
  }
  summary.push(record)
  console.log(
    group,
    count,
    record.reference.join(','),
    record.reduced.join(','),
    ...[...record.meanWater, ...record.meanFood].map((x) => +x.toFixed(2)),
  )
}
assert.equal(results.length, 132)
await writeFile(
  new URL(
    '../results/habitat/' +
      (rich ? (process.argv.includes('--revision') ? 'compare-profile' : 'compare-integrated') : 'compare') +
      '.json',
    import.meta.url,
  ),
  JSON.stringify({ summary, rows: results }, null, 2) + '\n',
)
