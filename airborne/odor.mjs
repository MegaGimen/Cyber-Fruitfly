import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat, target } from '../habitat/world.mjs'
import { sample } from '../habitat/daily.mjs'
import { integrate } from '../habitat/facility.mjs'
import { mean } from '../motor/connect.mjs'

import { screen } from '../observe/world/screens.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { mount } from '../retinal/adaptation.mjs'
import { source } from '../retinal/trials.mjs'
import { bearing } from './bearing.mjs'

const seeds = [622081, 687109],
  arms = ['intact', 'odorless', 'history', 'local', 'noOA', 'noStart']
const plan = seeds.flatMap((seed) => [1, -1].flatMap((side) => arms.map((arm) => ({ seed, side, arm }))))
const h = createHash('sha256').update(await source())
for (const k of ['odor.mjs', 'ODOR.md', 'bearing.mjs', 'food.mjs'])
  h.update(await readFile(new URL(k, import.meta.url)))
const tag = h.digest('hex')
const columns = 'ms x y z food pn hunger history janu evidence oa drive upper jump flights'.split(' ')
const path = new URL('../results/life/air-odor.json', import.meta.url)
assert.deepEqual(await seal(), lock)
function run(q) {
  const start = process.cpuUsage(),
    at = performance.now()
  const { arm, side, seed } = q
  const box = screen('high', side)
  const env = ambient({ temperature: 25, windX: -8, windY: -side * 2.7 })
  const cfg = integrate({
    seed,
    env,
    flies: [{ x: -30, y: 0, energy: 0.49, water: 0.94 }],
    boxes: [box],
    food: [
      target(6, side * 3.2, {
        units: 3.4,
        r: 4.9,
        protein: 0.7,
        acv: 0,
        molarity: 0.7,
        aroma: arm === 'odorless' ? 0 : 1,
      }),
    ],
    cut: { OA: arm === 'noOA', initiation: arm === 'noStart' },
  })
  const w = install(new Habitat(cfg), lock.parameters),
    a = w.flies[0],
    b = a.brain,
    t = a.thorax

  bearing(w, 'static')
  mount(w, 'fast')
  const f = b.environment.flight,
    original = f.afferents.bind(f)
  // Restrict the intervention to initiation, not antennal input or navigation.
  const block = { seekFlight: ['local', 'noOA', 'noStart'].includes(arm), odorHistory: arm === 'history' }
  f.afferents = (b, s, cut) => original(b, s, { ...cut, ...block })
  let next = 0
  const rows = []
  while (w.ms < 10000) {
    w.env = weather(env, w.t)
    w.stepUntil(10000)
    assert.ok(w.maxError < 1e-5 && a.alive)
    if (w.ms >= next) {
      const z = [
        w.ms,
        a.x,
        a.y,
        a.z,
        a.stats.foodNL,
        b.pn,
        b.hunger,
        a.odorHistory.on,
        b.environment.janu,
        f.evidence,
        f.oa,
        mean(f.drive),
        f.wingSignal,
        f.legSignal,
        t.air.total,
      ]
      assert.ok(z.every(Number.isFinite))
      rows.push(z.map((v) => +v.toFixed(7)))
      next += 100
    }
  }
  const cpu = process.cpuUsage(start)
  return {
    ...q,
    rows,
    final: sample(w),
    error: w.maxError,
    first: t.events[0]?.start ?? null,
    cpu: (cpu.user + cpu.system) / 1e6,
    elapsed: (performance.now() - at) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
let records = []
if (process.argv.includes('--resume')) {
  try {
    const d = JSON.parse(await readFile(path))
    assert.equal(d.tag, tag)
    assert.deepEqual(d.plan, plan)
    records = d.records
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const q of plan.slice(records.length)) {
  const r = run(q)
  records.push(r)
  await writeFile(path.pathname + '.part', JSON.stringify({ tag, columns, plan, records }) + '\n')
  await rename(path.pathname + '.part', path)
  console.log(records.length, q.seed, q.side, q.arm, r.first, r.rows.at(-1).at(-1))
}
