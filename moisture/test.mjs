import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { EnvironmentCircuit } from '../motor/periphery.mjs'
import { Moisture } from './response.mjs'
import gains from './channels.json' with { type: 'json' }
const dir = new URL('../results/unified/moisture/', import.meta.url).pathname
const input = JSON.parse(readFileSync(dir + 'paths.json'))
const fig = JSON.parse(readFileSync(dir + 'fig3.json')).channels
const methods = { previous: null, sensory: null }
for (const mode of ['native', 'contacts', 'noGlu', 'posGlu']) {
  for (const which of ['DNa02', 'DNg13', 'both']) {
    const projection = [0, 0, 0]
    for (const row of input.sensitivity) {
      if (row.trial !== mode) continue
      for (const [j, k] of ['HRN_VP4', 'HRN_VP5', 'ORN_DP1m'].entries()) {
        for (const target of ['DNa02', 'DNg13']) {
          if (which === 'both' || which === target) projection[j] += row.profile[k][target].contrast * 0.5
        }
      }
    }
    const scale = Math.max(...projection.map(Math.abs))
    methods[mode + which] = projection.map((v) => v / scale)
  }
}
const f = (x) => +x.toFixed(10) + 0
const pick = (q) => {
  const z = new EnvironmentCircuit()
  if (q !== 'previous') z.moisture = new Moisture(methods[q])
  return z
}
function run(k, d, a, b, cut) {
  const unit = pick(k)
  const s = { temperature: [25, 25], humidity: [a, b], waterLips: [0, 0], biT: 0.5, thirst: d, waterValue: 0 }
  for (let i = 0; i < 100; i++) unit.sense(s, cut)
  return {
    turn: f(unit.turn),
    raw: f(unit.avoid),
    contrast: unit.moisture
      ? f(unit.moisture.contrast)
      : f(unit.rate[6] - unit.rate[7] - unit.rate[4] + unit.rate[5] - unit.ir8a[0] + unit.ir8a[1]),
    message: [...unit.rate.slice(4), ...unit.ir8a].map(f),
  }
}
const rows = {}
for (const [k, weights] of Object.entries(methods)) {
  const t = []
  for (const d of [0, 0.25, 0.5, 0.75, 1]) {
    for (const [label, cut] of Object.entries({
      intact: {},
      IR8a: { IR8a: true },
      IR68a: { moist: true },
      IR40a: { dry: true },
      Lkr: { Lkr: true },
      zero: { hygro: true },
      opponent: { hygroOpponent: true },
    })) {
      const eq = run(k, d, 50, 50, cut)
      assert.ok(Math.abs(eq.turn) < 1e-8)
      for (const [hi, lo] of [
        [70, 30],
        [100, 0],
        [100, 70],
        [55, 54],
      ]) {
        const l = run(k, d, hi, lo, cut),
          r = run(k, d, lo, hi, cut)
        assert.ok(Math.abs(l.contrast + r.contrast) < 1e-8)
        for (const v of [...l.message, ...r.message]) assert.ok(v >= 0 && v <= 1)
        if (label === 'zero') assert.equal(l.turn, 0)
        t.push({ d, label, hi, lo, l, r })
      }
    }
  }
  const standard = t.filter((a) => a.label === 'intact' && a.hi === 70)
  const complete =
    standard[0].l.turn < 0 && standard[0].r.turn > 0 && standard[4].l.turn > 0 && standard[4].r.turn < 0
  const polarity = weights ? weights[0] < 0 && weights[1] > 0 && weights[2] < 0 : null
  console.log(
    k,
    weights?.map(f),
    standard.map((a) => f(a.l.turn)),
    complete,
    polarity,
  )
  rows[k] = { projection: weights, threeDirections: polarity, bothStates: complete, trials: t }
}
const shifts = []
for (const key of ['IR8a', 'IR68a', 'IR40a']) {
  for (const [idx, [x, y]] of fig[key].rh.entries()) {
    for (const d of [0, 1]) {
      const j = { IR8a: 4, IR68a: 2, IR40a: 0 }[key]
      const prior = run('previous', d, x, y, {}).message,
        current = run('sensory', d, x, y, {}).message
      const diff = current[j + 1] - current[j]
      const value = fig[key].deltaF[idx][d]
      assert.equal(Math.sign(diff), Math.sign(value))
      shifts.push({
        key,
        x,
        y,
        d,
        value,
        previous: f(prior[j + 1] - prior[j]),
        current: f(diff),
        estimated: f(((gains[key][d] * Math.abs(y - x)) / 100) * Math.max(...fig[key].slope.map(Math.abs))),
      })
    }
  }
}
const file = dir + 'response.json',
  summary = { shifts, rows }
if (process.argv.includes('--check')) assert.deepEqual(summary, JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(summary) + '\n')
