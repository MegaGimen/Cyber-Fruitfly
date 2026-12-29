// An isolated SEZ preparation. External commands consist exclusively of
// receptor spikes or rates. There is no dish, action or absorption model.
import assert from 'node:assert/strict'
import panel from '../results/audit/per_panel.json' with { type: 'json' }
import bins from '../dew/bins.json' with { type: 'json' }
import water from '../thirst_circuit/water_state.json' with { type: 'json' }
import effect from '../results/unified/contact/sensitivity.json' with { type: 'json' }
import reference from '../dew/hz.json' with { type: 'json' }
export const { cells, external, n } = panel
export const all = cells.concat(external)
const { max, round, exp, tanh } = Math
const density = cells.reduce((v, x) => v + x.inputs, 0) / cells.reduce((v, x) => v + x.areaUM2, 0)
const normalization = panel.beta / (0.275 * effect.peak)
const isWater = (t) => t === 'LB3a'
const isSweet = (t) => t === 'LB3b' || t === 'LB3c'
const receptor = (t) => isWater(t) || isSweet(t)
const grn = external.flatMap(({ type }, i) => (receptor(type) ? [i + n] : []))
const edges = panel.rows.filter(([i]) => i < n || receptor(all[i].type))
const totals = new Int32Array(n)
const outputs = all.map(() => [])
const incoming = cells.map(() => [])
for (const [i, j, count] of edges) {
  const w = count * all[i].sign
  totals[j] += count
  outputs[i].push([j, w])
  incoming[j].push([i, w])
}
for (let i = 0; i < n; i++) assert.equal(totals[i], cells[i].panelInputs)
assert.equal(grn.length, 51)
export const measured = {
  n,
  grn: grn.length,
  pairs: edges.length,
  contacts: edges.reduce((u, v) => u + v[2], 0),
  density,
  normalization,
  fullMean: cells.reduce((u, v) => u + v.inputs, 0) / n,
  high: water.high / water.regular,
  peak: effect.peak,
}
export const labels = ['sham', 'Cameron', 'Chen', 'Lau', 'high', 'sweet', 'water160', 'sugar160']
export function exposures(label) {
  assert.ok(labels.includes(label))
  const sweet = label === 'sweet' || label === 'sugar160'
  return Array.from({ length: 10 }, (_, k) => {
    const r =
      label === 'sham'
        ? 0
        : label === 'Cameron' || label === 'Chen'
          ? reference[label].wild
          : label === 'Lau'
            ? bins.corrected[k]
            : label === 'high'
              ? bins.corrected[k] * measured.high
              : label === 'sweet'
                ? 100
                : 160
    // Cameron applies only to 0–1 s. Chen is a 0.5–2 s average. Constant
    // tests at either rate are transfer probes, not reconstructed onsets.
    return sweet ? [0, r] : [r, 0]
  })
}
export const profiles = ['panel', 'oral', 'full', 'area', 'bounded']
function load(c, k) {
  switch (k) {
    case 'panel':
      return c.panelInputs
    case 'oral':
      return c.oralInputs
    case 'full':
      return c.inputs
    case 'area':
      return c.areaUM2 * density
    case 'bounded':
      return c.inRange ? c.areaUM2 * density : c.inputs
  }
  throw Error('Unknown load ' + k)
}
const notched = (cut, n) => cut === n.type || cut === n.bodyId
const ph = (seed, body) => {
  let x = Math.imul(seed + 1, 0x9e3779b9) ^ body
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
// The rate model uses the same 0.02 of current and gain 2.65 that
// predate this comparison. No injected bias. Absolute voltages below
// are only used in the separately integrated spiking preparations.
export function rates(key, label, cut = null) {
  const denom = cells.map((x) => load(x, key))
  const a = new Float64Array(all.length),
    b = new Float64Array(n)
  const profile = exposures(label)
  const h = 1 - exp(-0.0025 / 0.012),
    sum = Array.from({ length: 15 }, () => new Float64Array(n))
  const inhibited = cells.map((c) => notched(cut, c))
  for (let t = 0; t < 1200; t++) {
    const bin = Math.floor(t / 80),
      p = profile[bin]
    for (const j of grn) a[j] = p && !notched(cut, all[j]) ? p[+isSweet(all[j].type)] / 100 : 0
    for (let j = 0; j < n; j++) {
      let s = 0
      const row = incoming[j]
      for (let k = 0; k < row.length; k++) s += row[k][1] * a[row[k][0]]
      b[j] = inhibited[j] ? 0 : max(0, tanh((s / denom[j] - 0.02) * 2.65))
    }
    for (let j = 0; j < n; j++) {
      a[j] += h * (b[j] - a[j])
      sum[bin][j] += a[j] / 80
    }
  }
  return sum
}
const dl = exp(-0.1 / 20),
  ds = exp(-0.1 / 5),
  a = (dl - ds) / 3
const prior = 0.275,
  delay = 18,
  ring = delay + 1
function factor(c, key) {
  if (key === 'unit') return 1
  if (key === 'area') return normalization / c.areaUM2
  if (key === 'bounded') return c.inRange ? normalization / c.areaUM2 : 1
  if (key === 'ach') return normalization / c.areaUM2
  return (normalization * density) / load(c, key)
}
// Feed unitary events with independent phases. At fixed 0.1-ms resolution
// a spike emitted at boundary t changes synaptic current at t+18. Current
// then drives the voltage beginning on the following interval.
export function spiking(key, label, seed, cut = null) {
  const profile = exposures(label)
  const f = cells.map((c) => prior * factor(c, key))
  const off = cells.map((c) => notched(cut, c))
  const active = grn.filter((i) => !notched(cut, all[i]))
  const phase = new Float64Array(all.length)
  for (const i of active) phase[i] = ph(seed, all[i].bodyId)
  const v = new Float64Array(n),
    s = new Float64Array(n),
    dead = new Int32Array(n),
    q = new Float64Array(ring * n)
  const sums = Array.from({ length: 15 }, () => new Float64Array(n))
  const emit = (i, offset) => {
    const r = outputs[i]
    for (let k = 0; k < r.length; k++) {
      const j = r[k][0]
      q[offset + j] += r[k][1] * (key === 'ach' && all[i].sign !== 1 ? prior : f[j])
    }
  }
  for (let t = 1; t <= 30000; t++) {
    const offset = (t % ring) * n,
      target = ((t + delay) % ring) * n
    const k = Math.floor((t - 1) / 2000),
      p = profile[k],
      bin = sums[k]
    if (p)
      for (const i of active) {
        phase[i] += p[+isSweet(all[i].type)] * 0.0001
        if (phase[i] >= 1) {
          phase[i] -= 1
          emit(i, target)
        }
      }
    for (let i = 0; i < n; i++) {
      const g = s[i]
      s[i] = g * ds + q[offset + i]
      q[offset + i] = 0
      if (off[i] || dead[i] >= t) continue
      v[i] = v[i] * dl + g * a
      if (v[i] > 7) {
        v[i] = 0
        dead[i] = t + 22
        bin[i] += 5
        emit(i, target)
      }
    }
  }
  return sums
}
export const groups = [
  'ANXXX462a',
  'DNge173',
  'DNge174',
  'GNG175',
  'GNG229',
  'GNG132',
  'GNG215',
  'DNg67',
  'GNG232',
  'GNG042',
  'GNG054',
  'GNG228',
  'GNG585',
  'GNG015',
  'GNG017',
  'GNG120',
  'GNG108',
  'GNG588',
  'MN9',
  'MN4a',
  'MN6',
  'MN8',
]
export function summary(sums) {
  const result = {}
  for (const key of groups) {
    const idx = cells.flatMap((c, i) => (c.type === key ? [i] : []))
    assert.ok(idx.length > 0, key)
    const values = sums.map((r) => idx.reduce((u, i) => u + r[i], 0) / idx.length)
    assert.ok(values.every((k) => Number.isFinite(k) && k >= 0))
    result[key] = values.map((v) => round(v * 1e7) * 1e-7)
  }
  return result
}
