// Actual release, no assigned chemical pulse train or target orientation.
import { release } from '../perception/scenes.mjs'
import { CalorimetryRoom } from '../exchange/room.mjs'
import { RelayRoom } from './direct.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const pilot = process.argv.includes('--pilot'),
  check = process.argv.includes('--check')
const file = new URL('../results/unified/sap/body.json', import.meta.url).pathname
const partial = process.env.CYBER_TASTE_PROGRESS ?? file + '.partial'
const saved = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(partial))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(p + '.tmp', p)
}
const variants = {
  previous: null,
  observe: { recordOnly: true },
  current: {},
  events: { mode: 'events' },
  links: { cuts: [['GNG143', 'GNG108']] },
  upper: { cuts: [['LgAG2']] },
  restore: {},
}
function run(id, seed, arm) {
  const cfg = release(id)
  cfg.seed = seed
  const spec = variants[arm]
  const w = spec
    ? new RelayRoom(cfg, { map: seed % 8, phase: seed / 2 ** 32, ...spec })
    : new CalorimetryRoom(cfg)
  const ledger = new IntakeLedger(w)
  const [a] = w.flies
  assert.equal(w.flies.length, 1)
  const time = {},
    sum = {},
    maxima = {},
    bins = []
  let last = {},
    total = 0,
    leg = 0,
    lab = 0
  const hash = createHash('sha256')
  while (w.ms < (pilot ? 1400 : 4500)) {
    w.step()
    const ch = a.palate,
      m = a.brain.mouth
    ledger.tick(w)
    hash.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.e,
        a.thermal.water,
        a.proboscis,
        m.pump,
        m.hinge,
        ...m.lab,
        a.thorax.air.total,
        a.stats.foodNL,
        a.stats.waterNL,
      ]),
    )
    const tick = (key, v) => {
      if (v > 0) time[key] ??= w.ms
    }
    tick('oldFoot', a.stimulus.tarsal.some(Boolean))
    tick('leg', ch?.legs.some(Boolean))
    tick('lip', ch?.lips.some(Boolean))
    tick('water', a.stats.waterNL)
    tick('food', a.stats.foodNL)
    if (ch) {
      total += ch.primary.total
      for (const [k, c] of Object.entries(ch.primary.counts)) {
        sum[k] = (sum[k] ?? 0) + c
        tick(k, c)
      }
      leg += +ch.legs.some(Boolean)
      lab += +ch.lips.some(Boolean)
    }
    for (const [k, v] of Object.entries({
      pump: m.pump,
      hinge: m.hinge,
      open: m.open,
      reach: a.proboscis,
      ...ch?.commands,
    })) {
      assert.ok(Number.isFinite(v))
      maxima[k] = Math.max(maxima[k] ?? 0, v)
    }
    if (w.ms % 500 === 0 || w.ms === (pilot ? 1400 : 4500)) {
      const delta = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v - (last[k] ?? 0)]))
      bins.push({
        t: w.ms,
        delta,
        x: a.x,
        y: a.y,
        z: a.z,
        food: a.stats.foodNL,
        pure: a.stats.waterNL,
        pump: m.pump,
        open: m.open,
        leg,
        lab,
      })
      last = { ...sum }
    }
  }
  return {
    spec: { id, seed, arm },
    time,
    sum,
    ms: w.ms,
    total,
    leg,
    lab,
    maxima,
    bins,
    food: a.stats.foodNL,
    drink: a.stats.waterNL,
    air: a.thorax.air.total,
    ledger: ledger.finish(),
    digest: hash.digest('hex'),
  }
}
let count = 0
for (const seed of pilot ? [4119] : [4119, 105821, 271723, 891211])
  for (const id of pilot ? ['fruit', 'pool'] : ['fruit', 'pool', 'screen', 'hungrySolo']) {
    const outputs = {}
    for (const arm of Object.keys(variants)) {
      if (pilot && ['links', 'upper'].includes(arm)) continue
      const j = count++
      let data = saved[j]
      if (!data || (check && (seed === 4119 || process.argv.includes('--all')))) {
        assert.ok(data || !check)
        const record = run(id, seed, arm)
        if (check) assert.deepEqual(record, data)
        else {
          data = record
          saved.push(record)
        }
      }
      assert.deepEqual(data.spec, { id, seed, arm })
      outputs[arm] = data
      console.log(
        seed,
        id,
        arm,
        data.food.toFixed(4),
        data.drink.toFixed(4),
        data.leg,
        data.lab,
        data.sum.LgAG2,
        data.sum.GNG588,
        data.sum.MN9,
        data.sum.MN4a,
        data.sum.MN4b,
        data.maxima.hinge,
      )
      if (!check && !pilot) save(partial)
    }
    assert.equal(outputs.previous.digest, outputs.observe.digest)
    if (id === 'pool') for (const q of Object.values(outputs)) assert.equal(q.digest, outputs.previous.digest)
    assert.deepEqual({ ...outputs.restore, spec: outputs.current.spec }, outputs.current)
  }
if (!pilot && !check) save(file)
