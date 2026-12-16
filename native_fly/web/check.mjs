// Headless WASM parity and intervention tests. Nothing in this file is
// bundled into the public engine.
import load from '@mujoco/mujoco'
import { Bench } from './experiment.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
const read = (name) => readFileSync(new URL('../../' + name, import.meta.url))
const rig = JSON.parse(gunzipSync(read('docs/lab/body.gz')))
const mj = await load({ wasmBinary: gunzipSync(read('docs/lab/engine.gz')) })
const b = new Bench(mj, rig)
const films = [
  'roll',
  'roll-haltere',
  'roll-wingCS',
  'roll-slow',
  'roll-large',
  'roll-noFeather',
  'pitch',
  'pitch-haltere',
  'pitch-b1',
  'pitch-b2',
  'pitch-dive',
]
const out = []
try {
  for (const key of films) {
    const payload = gunzipSync(read('docs/recordings/' + key + '.bin'))
    const n = payload.readUInt32LE(0)
    const original = JSON.parse(payload.toString('utf8', 4, n + 4))
    const { axis, torqueNnm, pulseMs, durationMs, seed, cut } = original.result
    const result = b.run({ seed, axis, cut, torqueNnm, pulseMs, durationMs })
    const r = result.result,
      q = original.result
    assert.equal(result.positions.length, 961 * rig.nq)
    const before = result.signals.slice(0, 240).every((s) => s.at(-2) < 0.001)
    assert(before)
    const early = result.signals.slice(0, 320).map((s, i) => Math.abs(s.at(-2) - original.signals[i].at(-2)))
    const earlyMax = Math.max(...early)
    const row = {
      key,
      engine: r.engine,
      seed,
      cut,
      torqueNnm,
      peakPython: q.peakDeg,
      peakWeb: r.peakDeg,
      earlyMax,
      stablePython: q.recovered,
      stableWeb: r.recovered,
      settlePython: q.settleMs,
      settleWeb: r.settleMs,
    }
    out.push(row)
    console.log(
      key,
      r.recovered,
      r.settleMs,
      Math.abs(q.peakDeg - r.peakDeg).toPrecision(4),
      earlyMax.toPrecision(4),
    )
  }
  const basic = { seed: 42, axis: 'roll', cut: 'intact', torqueNnm: 0, pulseMs: 600, durationMs: 3 }
  const zero = b.run(basic)
  assert(zero.result.peakDeg < 0.001 && zero.result.contacts === 0 && !zero.result.recovered)
  const custom = { ...basic, axis: 'pitch', torqueNnm: -9.5, pulseMs: 589.25, durationMs: 4.5 }
  const trial = b.run(custom)
  assert(trial.result.recovered)
  assert.equal(trial.signals.filter((x) => x[24] !== 0).length, 18)
  assert.equal(trial.signals.find((x) => x[24] !== 0)[0], 589.25)
  const large = b.run({ ...basic, torqueNnm: 38 })
  assert(!large.result.recovered)
  assert.deepEqual(trial.positions, b.run(custom).positions)
  assert.throws(() => b.run({ ...basic, torqueNnm: Infinity }))
  assert.throws(() => b.run({ ...basic, seed: 1.1 }))
  assert.throws(() => b.run({ ...basic, cut: 'fake' }))
} finally {
  b.dispose()
}
if (process.argv.includes('--save')) {
  const lines = [Object.keys(out[0]).join(','), ...out.map((x) => Object.values(x).join(','))]
  writeFileSync(new URL('../../results/balance/wasm.csv', import.meta.url), lines.join('\n') + '\n')
}
assert(
  out.every((row) => row.stableWeb === row.stablePython && Math.abs(row.peakWeb - row.peakPython) < 0.001),
)
assert(out.every((row) => row.earlyMax < 0.001))
assert(out.filter((row) => row.stablePython).every((row) => Math.abs(row.settleWeb - row.settlePython) < 2))
