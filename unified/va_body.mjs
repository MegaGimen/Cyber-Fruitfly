import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { couplePN, referenceHz } from './va_input.mjs'
import { cord, sets } from './va_bench.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/contact/va_body.json', import.meta.url)
const rounds = ['rivals', 'orchard', 'thirst', 'hungry', 'trio', 'court']
const arms = [
  'reference',
  'fifteen',
  'incoming',
  'outgoing',
  'silence',
  'noCVA',
  'noOr47b',
  'direct',
  'restore',
]
const plan = rounds.flatMap((name) => arms.map((key) => [name, key]))
const result = { plan, referenceHz, rows: [] }
const path = process.env.CYBER_VA_PROGRESS
const check = process.argv.includes('--check')
if (check || process.argv.includes('--resume')) {
  const z = JSON.parse(await readFile(check ? file : path))
  assert.deepEqual(z.plan, plan)
  assert.equal(z.referenceHz, referenceHz)
  result.rows = z.rows
}
const count = body.eyes.reduce((n, e) => n + e.idx.length, 0)
function run(name, arm) {
  const w = new Community(setup(name))
  const males = w.flies.filter((a) => a.sex === 'M')
  const stats = males.map((a) => {
    a.rival.photo = new Float32Array(count)
    a.rival.core = cord(arm)
    couplePN(a, arm === 'fifteen' ? 15 : referenceHz)
    return {
      first: null,
      song: 0,
      contact: null,
      seal: null,
      chemical: 0,
      peak: 0,
      tonic: 0,
      tc: 0,
      motion: 0,
      proximal: 0,
      trace: [],
    }
  })
  if (arm === 'noCVA') w.cut.cVA = w.dark.cVA = true
  if (arm === 'noOr47b') w.cut.Or47b = w.dark.Or47b = true
  for (let j = 0; j < 450; j++) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    males.forEach((a, i) => {
      const r = stats[i],
        n = a.rival.core
      if (a.muscle.song > 0.2) {
        r.song++
        r.first ??= w.ms
      }
      for (const site of a.stimulus.sites) {
        if (site.leg < 2) r.contact ??= w.ms
        if (site.segment < 4) r.proximal++
      }
      r.tc += sets.v2LN36.reduce((s, k) => s + n.spikes[k], 0)
      r.chemical += a.brain.chem * 0.01
      r.tonic += a.brain.P1 * 0.01
      r.peak = Math.max(a.brain.P1, r.peak)
      r.motion += a.speed * 0.01
      if (j % 25 === 24)
        r.trace.push([a.x, a.y, a.z, a.brain.P1, a.muscle.song, a.brain.chem, a.rival.sum.VA1v_adPN, r.tc])
    })
  }
  males.forEach((a, i) => {
    const r = stats[i]
    r.seal = w.links.find((z) => z.male === a)?.seal.first ?? null
    r.food = a.stats.foodNL
    r.water = a.stats.waterNL
    r.spikes = a.rival.sum
    r.latent = Array.from(a.scentRelay.rates)
  })
  return { name, arm, stats, error: w.maxError }
}
for (const [j, [name, arm]] of plan.entries()) {
  if (!check && result.rows[j]) continue
  if (check && ![0, 3, 9, 11].includes(j)) continue
  const q = run(name, arm)
  if (check) assert.deepEqual(q, result.rows[j])
  else {
    result.rows.push(q)
    if (path) {
      await writeFile(path + '.part', JSON.stringify(result))
      await rename(path + '.part', path)
    }
  }
  const f = q.stats[0]
  console.log(
    j,
    name,
    arm,
    f.tc,
    f.spikes.VA1v_adPN,
    f.chemical.toFixed(2),
    f.tonic.toFixed(2),
    f.song,
    f.first,
    f.contact,
    f.seal,
    f.food.toFixed(2),
    f.water.toFixed(2),
  )
}
for (const name of rounds) {
  const set = result.rows.filter((q) => q.name === name)
  assert.equal(set.length, arms.length)
  assert.deepEqual(set[0].stats, set.at(-1).stats)
}
if (!check) await writeFile(file, JSON.stringify(result) + '\n')
