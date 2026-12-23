import { onLiquid, wirePads } from './pads.mjs'
import { ContactRoom } from '../labella/room.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { release } from '../perception/scenes.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
let tests = 0
for (const dir of [1, -1])
  for (const m of [1, -1])
    for (const r of [0.1, 1, 3]) {
      const f = { x: 0, y: 0, r, amount: 1 }
      for (const [y, z, wet] of [
        [0, 0.15, true],
        [r + 0.02, 0.25, true],
        [r + 0.020001, 0.25, false],
        [r, 0.27, true],
        [r, 0.270001, false],
        [r + 0.016, 0.262, true],
        [r + 0.016, 0.262001, false],
        [0, -0.02001, false],
      ]) {
        const pad = {
          center: { x: dir * 0.008, y: m * y, z },
          axis: { x: dir * (r + 0.4), y: 0, z: 0 },
          size: [0.02],
        }
        assert.equal(onLiquid(pad, f), wet, [r, y, z, dir, m])
        assert.equal(onLiquid(pad, { ...f, amount: 0 }), false)
        tests += 2
      }
    }
console.log('wet checks', tests)
const pilot = process.argv.includes('--pilot')
const check = process.argv.includes('--check')
const file = new URL('../results/unified/sap/feet.json', import.meta.url).pathname
const stored = check ? JSON.parse(readFileSync(file)) : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(stored) + '\n')
  renameSync(p + '.tmp', p)
}
const path = process.env.CYBER_PADS ?? file + '.partial'
for (const seed of pilot ? [4119] : [4119, 105821, 271723, 891211])
  for (const id of pilot
    ? ['pool', 'fruit']
    : ['pool', 'fruit', 'screen', 'thirstSolo', 'hungrySolo', 'orchardSolo'])
    for (const changed of [false, true]) {
      const k = stored.findIndex((x) => x.id === id && x.seed === seed && x.changed === changed)
      if (check) {
        assert.ok(k >= 0)
        if (!process.argv.includes('--all') && (seed !== 4119 || !['pool', 'fruit'].includes(id))) continue
      }
      const cfg = release(id)
      cfg.seed = seed
      const w = new ContactRoom(cfg),
        [a] = w.flies,
        balance = new IntakeLedger(w)
      assert.equal(w.flies.length, 1)
      wirePads(a, changed)
      const dimensions = ['sugarL', 'sugarR', 'waterL', 'waterR']
      const pair = Object.fromEntries(dimensions.map((k) => [k, [0, 0, 0, 0]]))
      const first = {},
        frequency = [0, 0, 0, 0]
      const list = []
      while (w.ms < (pilot ? 1500 : 12000)) {
        w.step()
        balance.tick(w)
        const { old, current, hit, depth, at } = a.pads.last
        assert.equal(at, w.ms - 10)
        const observed = [...a.stimulus.tarsal.slice(0, 2), ...a.stimulus.waterPads]
        assert.deepEqual(observed, changed ? current : old)
        for (let i = 0; i < 4; i++) {
          pair[dimensions[i]][+(old[i] > 0) * 2 + +(current[i] > 0)]++
          frequency[i] += +(hit[i] >= 0)
        }
        if (old.some(Boolean)) first.point ??= w.ms
        if (current.some(Boolean)) first.mesh ??= w.ms
        if (a.jaw.last?.index >= 0) first.mouth ??= w.ms
        if (
          w.ms <= 200 ||
          w.ms % 500 === 0 ||
          first.point === w.ms ||
          first.mesh === w.ms ||
          first.mouth === w.ms
        )
          list.push([w.ms, old, current, hit, depth])
      }
      const data = {
        id,
        seed,
        changed,
        ms: w.ms,
        pair,
        first,
        frequency,
        list,
        balance: balance.finish(),
        food: a.stats.foodNL,
        water: a.stats.waterNL,
        flight: a.thorax.air.total,
      }
      if (check) assert.deepEqual(data, stored[k])
      else {
        stored.push(data)
        if (!pilot) save(path)
      }
      console.log(
        seed,
        id,
        +changed,
        first.point,
        first.mesh,
        first.mouth,
        data.food.toFixed(4),
        data.water.toFixed(4),
        frequency,
      )
    }
if (!pilot && !check) save(file)
