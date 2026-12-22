import './native_node.mjs'
import { Community } from './world.mjs'
import { presets, setup } from './scenes.mjs'
import { writeFile, rename, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const h = createHash('sha256')
for (const name of [
  'world.mjs',
  'native_ids.json',
  '../docs/cns/index.json',
  '../observe/world/cns.mjs',
  'rivals.mjs',
  'social-plan.md',
  'maturation.mjs',
  'time.mjs',
  'longevity.json',
  'scenes.mjs',
  'study.mjs',
  'PLAN.md',
])
  h.update(await readFile(new URL(name, import.meta.url)))
const version = h.digest('hex')
const long = process.argv.includes('--long')
const file = new URL(
  '../results/unified/social/' + (long ? 'long' : 'competition') + '.json',
  import.meta.url,
)
function snap(w) {
  return {
    ms: w.ms,
    flies: w.flies.map((a) => {
      const r = a.reproductive
      return {
        sex: a.sex,
        x: a.x,
        y: a.y,
        z: a.z,
        energy: a.e,
        water: a.thermal.water,
        foodNL: a.stats.foodNL,
        waterNL: a.stats.waterNL,
        flights: a.thorax.air.total,
        landings: a.thorax.landed,
        hunger: a.brain.hunger,
        thirst: a.stimulus.thirst,
        food: a.brain.food,
        P1: a.brain.P1,
        song: a.muscle.song,
        hearing: a.brain.sound,
        writes: a.memory.writes,
        changed: a.memory.changed,
        sperm: r.tract?.spermReceived,
        stored: r.tract?.stored,
        used: r.tract?.used,
        laid: r.tract?.eggs.length,
        ovulated: r.tract?.ovulated,
        alive: a.alive,
      }
    }),
    contact: w.links.map((l) => l.seal.pressure),
  }
}
function run(id, seed, seconds) {
  const w = new Community({ ...setup(id), seed })
  const history = [snap(w)],
    events = []
  const record = w.flies.map((a) => ({
    firstFood: null,
    firstWater: null,
    firstAir: null,
    peakSong: 0,
    songSeconds: 0,
    peakP1: 0,
  }))
  const cpu = process.cpuUsage(),
    at = performance.now()
  while (w.ms < seconds * 1000) {
    w.step()
    for (const [i, a] of w.flies.entries()) {
      const m = record[i]
      if (!m) continue
      if (a.stats.foodNL > 0) m.firstFood ??= w.t
      if (a.stats.waterNL > 0) m.firstWater ??= w.t
      if (a.thorax.air.total) m.firstAir ??= w.t
      if (a.muscle.song > 0.2) m.songSeconds += 0.01
      m.peakSong = Math.max(m.peakSong, a.muscle.song)
      m.peakP1 = Math.max(m.peakP1, a.brain.P1)
    }
    if (w.ms % (long ? 10000 : 1000) === 0) history.push(snap(w))
    if (long && w.ms % 60000 === 0)
      console.log(
        w.t,
        w.flies.map((a) => a.e.toFixed(3)),
        w.links[0].seal.engaged,
        w.links[0].seal.longest,
        w.flies[1].reproductive.tract.spermReceived,
        w.brood.length,
        process.resourceUsage().maxRSS,
      )
  }
  for (const l of w.links) {
    assert.equal(l.male.reproductive.store.ejected, l.female.reproductive.tract.spermReceived)
    events.push(...l.seal.events)
  }
  assert.ok(w.maxError < 1e-5)
  const cost = process.cpuUsage(cpu)
  return {
    id,
    seed,
    seconds,
    events,
    history,
    record,
    brood: w.brood,
    error: w.maxError,
    cpu: (cost.user + cost.system) / 1e6,
    elapsed: (performance.now() - at) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
const plan = long
  ? [['orchard', 4119, 4500]]
  : [4119, 105821, 271723, 891211].flatMap((seed) =>
      ['orchard', 'hungry', 'thirst'].map((k) => [k, seed, 60]),
    )
const rows = []
for (const [id, seed, s] of plan) {
  const r = run(id, seed, s)
  rows.push(r)
  const a = r.history.at(-1).flies[0]
  console.log(id, seed, a.foodNL, a.waterNL, r.record[0].songSeconds, r.events.length, a.flights, a.writes)
  await writeFile(file.pathname + '.part', JSON.stringify({ version, plan, rows }) + '\n')
  await rename(file.pathname + '.part', file)
}
