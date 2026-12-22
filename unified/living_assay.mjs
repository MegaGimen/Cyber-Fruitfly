// The released observation-room dynamics. All scene modifications are
// pre-release body states / object lists. No behaviour labels feed back.
import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const pairs = ['orchard', 'hungry', 'thirst']
const seeds = [4119, 105821, 271723, 891211]
const scenarios = [...pairs, ...pairs.map((k) => k + 'Solo'), 'fruit', 'pool', 'screen', 'open', 'openFed']
const schedule = seeds.flatMap((seed) => scenarios.map((id) => ({ seed, id })))
const target = new URL('../results/unified/contact/resources.json', import.meta.url).pathname
const partial = process.env.CYBER_LIVING_PROGRESS ?? target + '.partial'
const check = process.argv.includes('--check')
const round = (x) => +x.toFixed(8)
function condition(id, seed) {
  const cfg = setup(id === 'openFed' ? 'open' : id.replace('Solo', ''))
  if (id.endsWith('Solo')) cfg.flies = cfg.flies.slice(0, 1)
  if (id === 'openFed') cfg.flies[0].energy = setup('orchard').flies[0].energy
  cfg.seed = seed
  return cfg
}
function run({ seed, id }, until = 60000) {
  const cfg = condition(id, seed)
  const w = new Community(cfg),
    [m] = w.flies,
    t = m.thorax
  const water = cfg.food?.find((p) => p.water)
  const anyFood = cfg.food?.filter((p) => !p.water) ?? []
  const tally = { foot: 0, lip: 0, pump: 0, song: 0, engaged: 0, walk: 0, blocked: 0 }
  const onset = {},
    depth = { water: null, fruit: null }
  const maxima = { hunger: 0, thirst: 0, p1: 0, tonic: 0, force: 0, stroke: 0 }
  const crossings = [],
    history = []
  let distance = 0
  while (w.ms < until) {
    const { x, y } = m
    w.step()
    assert.ok(w.maxError < 1e-5)
    const s = m.stimulus
    const tick = (key, v) => {
      if (v) {
        onset[key] ??= w.ms
        if (key in tally) tally[key]++
      }
    }
    const increment = Math.hypot(m.x - x, m.y - y)
    distance += increment
    const lip = Math.max(...s.waterLips) > 0
    tick('foot', s.waterFoot > 0)
    tick('lip', lip)
    tick('pump', lip && m.brain.mouth.pump > 0.2)
    tick('water', m.stats.waterNL > 0)
    tick('fruit', m.stats.foodNL > 0)
    tick('song', m.muscle.song > 0.2)
    tick(
      'engaged',
      w.links.some((l) => l.seal.engaged),
    )
    tick('walk', m.physical.support && increment > 0.01)
    tick('blocked', t.obstruction > 0)
    tick('takeoff', t.air.total)
    tick('landing', t.landed)
    tick('repeat', t.repeat)
    for (const [key, value] of [
      ['hunger', m.brain.hunger],
      ['thirst', s.thirst],
      ['p1', m.brain.P1],
      ['tonic', m.brain.wings.tonic],
      ['force', t.force],
      ['stroke', m.body.stroke],
    ]) {
      assert.ok(Number.isFinite(value), key)
      maxima[key] = Math.max(maxima[key], round(value))
    }
    for (const box of w.boxes) {
      const center = 0.5 * (box.left + box.right)
      if ((x - center) * (m.x - center) < 0) crossings.push([w.ms, round(m.y), round(m.z)])
      assert.ok(
        m.z >= box.height || m.y <= box.bottom || m.y >= box.top || m.x <= box.left || m.x >= box.right,
      )
    }
    for (const item of [...anyFood, ...(water ? [water] : [])]) {
      const k = item.water ? 'water' : 'fruit'
      const d = Math.hypot(m.x - item.x, m.y - item.y, m.z) - item.r
      depth[k] = Math.min(depth[k] ?? Infinity, round(d))
    }
    if (w.ms === 4500 || w.ms % 12000 === 0)
      history.push({
        ms: w.ms,
        flies: w.flies.map((a) => ({
          energy: round(a.e),
          water: round(a.thermal.water),
          x: round(a.x),
          y: round(a.y),
          z: round(a.z),
          alive: a.alive,
          fruit: round(a.stats.foodNL),
          drink: round(a.stats.waterNL),
          flights: a.thorax.air.total,
          landings: a.thorax.landed,
          relaunched: a.thorax.repeat,
        })),
        tally: { ...tally },
        p1: round(m.brain.P1),
        spikes: m.rival.sum.pC1cluster ?? 0,
      })
  }
  return {
    id,
    seed,
    ms: w.ms,
    depth,
    history,
    onset,
    maxima,
    crossings,
    totalTravel: round(distance),
    air: round(t.air.air * 0.01),
    power: t.spikes,
    maxHeight: round(t.altitude),
    memory: m.memory.writes,
    error: w.maxError,
  }
}
function save(file, v) {
  writeFileSync(file + '.temp', JSON.stringify(v) + '\n')
  renameSync(file + '.temp', file)
}
const records = check
  ? JSON.parse(readFileSync(target))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(partial))
    : []
if (check) assert.equal(records.length, schedule.length)
for (const [index, plan] of schedule.entries()) {
  if (index >= records.length) {
    records.push(run(plan))
    save(partial, records)
  }
  const r = records[index]
  assert.deepEqual({ id: r.id, seed: r.seed }, plan)
  assert.equal(r.ms, 60000)
  assert.equal(r.history.length, 6)
  const last = r.history.at(-1),
    a = last.flies[0]
  assert.ok(!a.drink || last.tally.lip > 0)
  assert.ok(a.relaunched <= Math.max(a.flights - 1, 0))
  if (check && [0, 2, 8, 9, 14, 39].includes(index))
    assert.deepEqual(run(plan, 4500).history, r.history.slice(0, 1))
  console.log(
    index,
    r.seed,
    r.id,
    a.fruit.toFixed(1),
    a.drink.toFixed(1),
    last.tally.foot,
    last.tally.lip,
    last.tally.pump,
    last.tally.engaged,
    a.flights,
    a.relaunched,
    a.alive,
  )
}
if (!check) save(target, records)
