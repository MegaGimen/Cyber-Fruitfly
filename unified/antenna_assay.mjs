// Single-male stimulation, common clock, no visual or motor input. Each
// measurement starts from resting state on an independent whole-graph replica.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { graph } from './native_node.mjs'
import { readout as groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import { Antennae, evoked } from './antenna.mjs'
import points from './antenna_response.json' with { type: 'json' }
import source from '../results/unified/antenna/source.json' with { type: 'json' }
import locators from './antenna_pose.json' with { type: 'json' }
const file = new URL('../results/unified/antenna/assay.json', import.meta.url)
const labels = [
  'ORN_DA1',
  'ORN_DA1_L',
  'ORN_DA1_R',
  'ORN_DA1_unknown',
  'DA1_lPN',
  'DA1_lPN_L',
  'DA1_lPN_R',
  'il3LN6',
  'M_lvPNm45',
  'M_lvPNm43',
  'DA1_vPN',
  'AL-AST1',
  'ORN_DL3',
  'DL3_lPN',
  'SS59911',
  'SS86900',
  'Tk',
  'AIP',
  'left',
  'right',
]
const sizes = Object.fromEntries(labels.map((k) => [k, groups[k].length]))
const round = (n) => +n.toFixed(6)
const freq = (d, curve) => {
  if (curve === 'hill') return 50 / (1 + (d / source.hill[0]) ** source.hill[1])
  return evoked(d)
}
for (const [mm, y] of points) assert.ok(Math.abs(evoked(mm) - y) < 1e-6)
for (let step = 1; step <= 5000; step++) assert.ok(evoked(step / 100) <= evoked((step - 1) / 100))
assert.equal(evoked(Infinity), 0)
const keys = ['ORN_DA1', 'DA1_lPN', 'il3LN6', 'M_lvPNm45', 'M_lvPNm43', 'DA1_vPN']
function run({
  l,
  r = l,
  hz,
  mode = 'pulse',
  offset = 0,
  cut = 'none',
  curve = 'log',
  seconds = 1,
  baseline = 0,
}) {
  const n = new NerveCord(graph, 0.275, 2000, 0.15)
  const nose = new Antennae(offset)
  const valL = cut === 'L' || cut === 'all' ? 0 : baseline + (hz ?? freq(l, curve))
  const valR = cut === 'R' || cut === 'all' ? 0 : baseline + (hz ?? freq(r, curve))
  const unknown =
    cut === 'omit' ? 0 : cut === 'assignL' ? valL : cut === 'assignR' ? valR : 0.5 * (valL + valR)
  if (cut === 'il3LN6') for (const i of groups.il3LN6) n.silent[i] = 1
  const saved = []
  if (['recurrent', 'transmission', 'inhibition'].includes(cut)) {
    const [pre, post] = {
      recurrent: ['ORN_DA1', 'ORN_DA1'],
      transmission: ['ORN_DA1', 'DA1_lPN'],
      inhibition: ['il3LN6', 'DA1_lPN'],
    }[cut]
    const posts = new Set(groups[post])
    for (const i of groups[pre])
      for (let j = graph.ptr[i]; j < graph.ptr[i + 1]; j++) {
        const packed = graph.links[j]
        if (posts.has(packed & 262143)) {
          saved.push([j, packed])
          graph.links[j] &= 262143
        }
      }
    assert.ok(saved.length)
  }
  const counts = Object.fromEntries(labels.map((k) => [k, 0])),
    peak = {},
    trough = {},
    onset = {},
    bins = []
  let all = 0,
    motor = 0,
    maxBurst = 0
  try {
    if (mode === 'tonic') {
      assert.equal(valL, valR)
      const v = valL < 3 ? 0 : 7 / -Math.expm1(-(1000 / valL - 2.1) / 20)
      for (const i of groups.ORN_DA1) {
        n.inject(i, v)
        if (v > 7) n.v[i] = v * -Math.expm1(-(((i * 0.61803398875 + offset) % 1) * (1000 / valL - 2.1)) / 20)
      }
    }
    for (let j = 0; j < seconds * 100; j++) {
      if (j % 50 === 0) bins.push(Object.fromEntries(keys.map((k) => [k, 0])))
      if (mode === 'pulse') nose.transduce(n, 0.01, valL, valR, unknown)
      n.advance()
      all += n.fired
      motor += n.efferent
      for (const k of labels) {
        let sum = 0
        for (const i of groups[k]) {
          sum += n.spikes[i]
          if (
            ['il3LN6', 'DA1_lPN_L', 'DA1_lPN_R', 'M_lvPNm45', 'SS59911', 'SS86900', 'Tk', 'AIP'].includes(k)
          ) {
            const value = membrane(n, i)
            peak[k] = Math.max(peak[k] ?? -52, value)
            trough[k] = Math.min(trough[k] ?? -52, value)
          }
        }
        counts[k] += sum
        if (sum) onset[k] ??= (j + 1) * 10
        if (k === 'ORN_DA1') maxBurst = Math.max(maxBurst, sum)
        if (k in bins.at(-1)) bins.at(-1)[k] += sum
      }
    }
  } finally {
    for (const [j, v] of saved) graph.links[j] = v
  }
  for (const k in peak) {
    peak[k] = round(peak[k])
    trough[k] = round(trough[k])
  }
  return {
    drive: [valL, valR, unknown].map(round),
    edges: saved.length,
    contacts: saved.reduce((a, [_, v]) => a + (v >>> 18), 0),
    seconds,
    counts,
    all,
    motor,
    maxBurst,
    peak,
    trough,
    onset,
    bins: seconds > 1 ? bins : [],
  }
}
const plan = []
const add = (id, options) => plan.push([id, options])
for (const [d] of points) add('SSR/' + d, { l: d })
for (const [d] of points) if (d !== 0.1) add('Hill/' + d, { l: d, curve: 'hill' })
for (const [d] of source.calcium.ORN) add('Calcium/' + d, { l: d })
for (const hz of [0, 2, 5, 10, 20, 35, 50])
  for (const mode of ['pulse', 'tonic'])
    for (const cut of ['none', 'recurrent']) add('rate/' + hz + '/' + mode + '/' + cut, { hz, mode, cut })
for (const l of [0.1, 0.75, 2, 5, 10])
  for (const run of ['transmission', 'inhibition', 'all', 'reset']) {
    add('pair/' + l + '/' + run, { l, cut: run === 'reset' ? 'none' : run })
  }
for (const baseline of [0, 2.25]) {
  for (const l of [0.75, 5, 1e12]) add('basal/' + baseline + '/' + l, { l, baseline })
  add('long/' + baseline, { l: 0.75, baseline, seconds: 10 })
}
// Figure 4: z=0.5 mm and x=+/-1.25 relative to the antennal midpoint.
// Distances are to the male abdomen, not the emitter's thorax.
const spacing = Math.hypot(...locators.left.map((x, i) => x - locators.right[i]))
for (const offset of [0, 0.23, 0.61])
  for (const side of [1, -1]) {
    const l = Math.hypot(0.5, 1.25 - side * spacing * 0.5)
    const r = Math.hypot(0.5, 1.25 + side * spacing * 0.5)
    for (const cut of ['none', 'L', 'R', 'il3LN6', 'inhibition', 'omit', 'assignL', 'assignR', 'reset']) {
      add('side/' + offset + '/' + (side === 1 ? 'L' : 'R') + '/' + cut, {
        l,
        r,
        offset,
        cut: cut === 'reset' ? 'none' : cut,
        seconds: 3,
      })
    }
  }
const rows = {}
const check = process.argv.includes('--check')
const old = check ? JSON.parse(await readFile(file)) : null
for (const [id, params] of plan) {
  assert.equal(rows[id], undefined)
  const row = run(params)
  rows[id] = row
  if (old) assert.deepEqual(row, old.rows[id], id)
  if (id.endsWith('/reset')) {
    const name = id.split('/')
    assert.deepEqual(
      row,
      rows[
        id.startsWith('side/')
          ? name.slice(0, -1).join('/') + '/none'
          : (name[1] === '0.75' || name[1] === '2' ? 'Calcium/' : 'SSR/') + name[1]
      ],
    )
  }
  if (id.startsWith('SSR/')) assert.ok(Math.abs(row.drive[0] - row.counts.ORN_DA1 / 204) < 1.5, id)
  if (params.cut === 'all' || params.hz === 0) assert.equal(row.all, 0)
  console.log(
    id,
    round(row.counts.ORN_DA1 / 204 / row.seconds),
    row.counts.DA1_lPN_L,
    row.counts.DA1_lPN_R,
    row.counts.il3LN6,
    row.counts.M_lvPNm45,
    row.counts.M_lvPNm43,
    row.motor,
  )
}
const result = { sizes, spacing, plan, rows }
if (check) assert.deepEqual(result, old)
else await writeFile(file, JSON.stringify(result) + '\n')
