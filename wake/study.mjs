import { measure } from '../night/validation.mjs'
import { install } from './field.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { max, min } = Math
const r = (x) => +x.toFixed(6)
export const branches = {
  none: { cut: { noGroundFlow: true } },
  floor: {},
  wings: { field: { removeBody: true } },
  body: { field: { removeWing: true } },
  separate: { cut: { windExcitation: true } },
  slower: { field: { cycles: 9 } },
  broad: { field: { disk: true } },
  alternate: { field: { secondary: true } },
}
export function inspect(q) {
  let field,
    acc = 0,
    above = 0,
    drag = 0,
    peak = 0
  const passes = []
  const row = measure(q, (w, params) => {
    install(w, params)
    const a = w.flies[0],
      m = a.mech,
      t = a.thorax
    field = m.floorField
    const observe = t.observe.bind(t)
    t.observe = (v, f, dt) => {
      const active = t.activeFlight
      const pitch = a.body.pitch
      const comp = field.bodyForce
      const k = t.landed
      const descending = a.vz < 0
      if (active) {
        if (!a.physical.support && descending) {
          acc += dt * comp
          drag += dt * max(0, m.wingForce - comp - 9.81 * 0.98462147)
          above += dt * +(m.wingForce > 9.81 * 0.98462147)
        }
        peak = max(peak, comp)
      }
      observe(v, f, dt)
      if (t.landed !== k) {
        passes.push({
          touch: w.t,
          body: r(comp),
          wing: r(m.wingForce - comp),
          maxBody: r(peak),
          impulse: r(acc),
          wingExcess: r(drag),
          againstWeight: r(above),
        })
        acc = above = drag = peak = 0
      }
      assert.equal(a.body.pitch, pitch)
    }
  })
  assert.equal(row.landed, passes.length)
  assert.ok(field.maxExtra >= 0)
  if (q.cut?.noGroundFlow) assert.ok(field.maxExtra === 0 && field.seconds === 0)
  return { ...row, force: { ...field }, passes }
}
export const plan = []
for (const seed of [40000, 40173, 40346, 30493])
  for (const gust of seed === 30493 ? [0, 1] : [0])
    for (const light of [0, 1]) {
      for (const [mode, { field = {}, cut = {} }] of Object.entries(branches)) {
        plan.push({ seed, gust, light, mode, seconds: seed === 30493 ? 150 : 75, cut, params: { field } })
      }
    }
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const group = process.argv[2]
  assert.ok(['first', 'sensitivity', 'control'].includes(group))
  const wanted = {
    first: ['none', 'floor'],
    sensitivity: ['slower', 'broad', 'alternate'],
    control: ['wings', 'body', 'separate'],
  }[group]
  const cases = plan.filter((q) => wanted.includes(q.mode))
  const path = new URL('../results/night/floor-' + group + '.json', import.meta.url)
  let rows = []
  if (process.argv.includes('--resume')) {
    try {
      const previous = JSON.parse(await readFile(path))
      assert.deepEqual(cases, previous.cases)
      rows = previous.rows
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const q of cases.slice(rows.length)) {
    const x = inspect(q)
    rows.push(x)
    await writeFile(path.pathname + '.part', JSON.stringify({ cases, rows }) + '\n')
    await rename(path.pathname + '.part', path)
    console.log(
      rows.length,
      q.seed,
      q.gust,
      q.light,
      q.mode,
      x.started,
      x.landed,
      x.resolved,
      x.repeat,
      r(x.maxImpact),
      x.clear,
      x.top,
      r(x.force.maxExtra),
      r(x.cpu),
    )
  }
}
