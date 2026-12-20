import map from './facets.json' with { type: 'json' }
import { Photometry, Compound, responses, variants, medians, attachCompound } from './compound.mjs'
import { solve } from './steps.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
const q = (x) => +x.toFixed(8) || 0
const path = (k) => new URL('../results/night/' + k + '.json', import.meta.url)
const check = process.argv.includes('--check')
const flying = process.argv.includes('--flight')
const resume = process.argv.includes('--resume')
function bench() {
  const rows = []
  for (const direction of ['off', 'on']) {
    const level = +(direction === 'on')
    for (const [channel, [on, off, tau]] of Object.entries(responses)) {
      const i = Object.keys(responses).indexOf(channel)
      const p = new Photometry(),
        fine = new Photometry()
      p.step(1 - level, 0)
      fine.step(1 - level, 0)
      p.step(level, tau)
      for (let j = 0; j < tau; j++) fine.step(level, 1)
      assert.ok(Math.abs(p.signal[i] - (level ? on : off)) < 1e-12)
      for (let j = 0; j < 4; j++) assert.ok(Math.abs(p.signal[j] - fine.signal[j]) < 1e-12)
      // Offset followed by the reverse contrast must leave the decaying
      // response to the first event intact, including its original sign.
      p.step(1 - level, tau)
      assert.ok(Math.abs(p.signal[i] - ((level ? off : on) + ((level ? on : off) * 2) / Math.E)) < 1e-12)
    }
    for (const [mode, params] of Object.entries(variants)) {
      const u = new Compound(params)
      const trace = []
      for (let ms = 0; ms <= 5500; ms += 10) {
        u.sample(ms <= 500 ? 1 - level : level, ms)
        if (ms <= 500 || mode === 'blank') assert.ok(u.result.every((x) => x === 0))
        if (ms >= 500 && ms <= 1000) {
          const pair = []
          for (let i = 0; i < 14; i += 2) pair.push(q((u.result[i] + u.result[i + 1]) / 2))
          trace.push([ms - 500, ...u.photo.signal.map(q), ...pair])
        }
      }
      assert.ok(u.result.every((x) => Math.abs(x) < 1e-6))
      rows.push({ direction, mode, params, trace })
      console.log(direction, mode, ...trace[5].slice(5).map((x) => +x.toFixed(2)))
    }
  }
  return {
    groups: Object.fromEntries(Object.entries(map.groups).map(([k, a]) => [k, a.length])),
    synapses: Object.fromEntries(
      Object.entries(map.edges).map(([k, a]) => [k, a.reduce((s, x, i) => s + (i % 3 === 2 ? x : 0), 0)]),
    ),
    responses,
    medians,
    columns: 'ms Mi1 Tm3 Tm1 Tm2 b1 b2 b3 i1 i2 ps1 tp2'.split(' '),
    rows,
  }
}
async function steps() {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    cases.push({ seed, mode: 'original', prior: true })
    for (const [mode, options] of Object.entries(variants)) cases.push({ seed, mode, options })
    cases.push({ seed, mode: 'disconnected', cut: { compoundMotor: true } })
  }
  const columns = 'ms peak b1 b2 b3 i1 i2 ps1 tp2 reach pitch'.split(' ')
  const file = path('facet-flights')
  const rows = []
  let ref = null
  if (resume || check) {
    try {
      ref = JSON.parse(await readFile(file))
      assert.deepEqual(ref.cases, cases)
      assert.deepEqual(ref.columns, columns)
      if (check) assert.equal(ref.rows.length, cases.length)
      else rows.push(...ref.rows)
    } catch (e) {
      if (check || e.code !== 'ENOENT') throw e
    }
  }
  const previous = JSON.parse(await readFile(path('step-turns')))
  for (const d of cases.slice(rows.length)) {
    const x = solve(d, attachCompound)
    const before = previous.rows[previous.cases.findIndex((z) => z.seed === d.seed && z.prior)]
    const part = (t) => t.light.filter((v) => v[0] <= 4)
    assert.deepEqual(part(x), part(before))
    if (['blank', 'disconnected', 'original'].includes(d.mode)) {
      assert.deepEqual(x.light, before.light)
      assert.deepEqual(x.events, before.events)
    }
    if (check) {
      const y = ref.rows[rows.length]
      for (const k of ['light', 'edge', 'events', 'trace', 'error']) assert.deepEqual(x[k], y[k])
    }
    rows.push(x)
    if (!check) {
      await writeFile(file.pathname + '.part', JSON.stringify({ cases, columns, rows }) + '\n')
      await rename(file.pathname + '.part', file)
    }
    const initial = x.light.find((z) => z[0] === 4)
    const project = (z) => z[3] * Math.cos(initial[7]) + z[4] * Math.sin(initial[7])
    const stop = x.light.find((z) => z[0] > 4 && z[0] <= 4.15 && z[1] && !z[2] && project(z) <= 0)
    console.log(
      rows.length,
      d.seed,
      d.mode,
      x.edge.flight,
      q(project(initial)),
      stop?.[0],
      x.edge.firstAfter,
      x.peakKiB,
    )
  }
}
if (flying) await steps()
else {
  const doc = bench()
  const file = path('facets')
  if (check) assert.deepEqual(doc, JSON.parse(await readFile(file)))
  else await writeFile(file, JSON.stringify(doc) + '\n')
}
