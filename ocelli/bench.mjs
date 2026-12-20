import { Ocellar, ol, vnc } from './lamp.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import map from './projection.json' with { type: 'json' }
const r = (x) => +x.toFixed(6) || 0
const variants = {
  normal: {},
  positive: { rectify: true },
  constantScale: { fixed: true },
  reversed: { polarity: -1 },
  fast: { slow: 0.05 },
  slow: { slow: 0.2 },
}
const groups = [
  'full',
  'ocellarIN',
  'ocellarDirect',
  'DNp28',
  'OCG01',
  'DNge107',
  'DNp18',
  'DNpe017',
  'ocellar',
]
const rows = []
for (const [mode, p] of Object.entries(variants)) {
  for (const block of groups) {
    const cut = { [block]: true }
    const obj = new Ocellar(p)
    const trace = []
    for (let ms = 0; ms <= 5000; ms += 10) {
      obj.sample(+(ms <= 500), ms, cut)
      const y = obj.result
      const pair = []
      for (let j = 0; j < 14; j += 2) pair.push(r((y[j] + y[j + 1]) / 2))
      if (ms <= 500 || block === 'ocellar') assert.ok(y.every((x) => x === 0))
      if (ms >= 500 && ms <= 950) trace.push([ms - 500, r(obj.transient), ...pair])
    }
    assert.ok(obj.result.every((x) => Math.abs(x) < 1e-5))
    rows.push({ mode, block, params: p, trace })
    if (mode === 'normal' || block === 'full') console.log(mode, block, '50ms', ...trace[5].slice(2))
  }
}
const path = new URL('../results/night/ocelli.json', import.meta.url)
const output = {
  groups: Object.fromEntries(Object.entries(map.groups).map(([k, x]) => [k, x.length])),
  counts: Object.fromEntries(
    Object.entries(map.edges).map(([k, x]) => [k, x.reduce((s, t, i) => s + (i % 3 === 2 ? t : 0), 0)]),
  ),
  median: [ol.mid, vnc.mid],
  labels: 'ms input b1 b2 b3 i1 i2 ps1 tp2'.split(' '),
  rows,
}
if (process.argv.includes('--check')) assert.deepEqual(output, JSON.parse(await readFile(path)))
else await writeFile(path, JSON.stringify(output) + '\n')
