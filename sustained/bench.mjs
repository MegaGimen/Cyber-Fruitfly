import { Attenuation, variants } from './gate.mjs'
import db from './coupling.json' with { type: 'json' }
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const names = ['lift', 'takeoff', 'boost', 'raiseIN', 'loom']
const r = (x) => +x.toFixed(9) || 0
const rows = []
for (const [arm, params] of Object.entries(variants)) {
  if (!params) continue
  for (const signal of ['blank', ...names, 'all']) {
    const a = new Attenuation(params)
    const values = Object.fromEntries(names.map((k) => [k, Float64Array.from(db.groups[k], (i) => 0)]))
    const trace = []
    for (let t = 0; t <= 150; t++) {
      for (const k of names) values[k].fill(+(t >= 10 && t < 60 && (k === signal || signal === 'all')))
      a.step(values, 0.01)
      if (t < 10 || arm === 'cut' || signal === 'blank') assert.ok(a.brake.every((x) => !x))
      assert.ok(a.brake.every((x) => x <= 0) && a.plp.every((x) => x >= 0 && x <= 1))
      if (t % 5 === 0) trace.push([t * 10, ...a.visual, ...a.motor, ...a.bypass, ...a.plp, ...a.brake].map(r))
    }
    rows.push({ arm, signal, trace })
    if (arm === 'full')
      console.log(
        arm,
        signal,
        trace[9].slice(3).map((x) => x.toFixed(3)),
      )
  }
}
const output = {
  variants,
  rows,
  columns: 'ms opticL opticR relayL relayR directL directR plpL plpR DNa10_L DNa10_R'.split(' '),
}
const url = new URL('../results/night/plp-input.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(await readFile(url)), output)
else await writeFile(url, JSON.stringify(output) + '\n')
