// Isolate direction of the aggregate premotor current. No desired motor
// response, grade, walking trajectory or obstacle is used in the projection.
import network from './retreat.json' with { type: 'json' }
import native from '../motor/projections.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { tanh, abs } = Math
const { P, vec, groups, cells } = projectors(network)
for (const k of ['mdn', 'legMN']) assert.deepEqual(groups[k], native.groups[k])
const origin = groups.mdn.map((i) => cells[i])
const premotor = groups.relay.map((i) => cells[i])
const targets = groups.legMN.map((i) => cells[i])
const muscles = [
  'Ti flexor MN',
  'Ti extensor MN',
  'Acc. ti flexor MN',
  'Tr flexor MN',
  'Tr extensor MN',
  'Sternal anterior rotator MN',
  'Sternal posterior rotator MN',
]
const lossNames = ['all', 'previousTypes', 'noLBL40', 'no07B', 'additional', 'noUncertain', 'direct']
const known = new Set(['LBL40', 'IN07B010'])
const r = (x) => +x.toFixed(7)
function connections(k, select) {
  const arr = network.edges[k]
  let count = 0,
    edges = 0
  for (let j = 0; j < arr.length; j += 3) {
    const idx = k.startsWith('mdn') ? arr[j] : arr[j + 1]
    if (!select || select(premotor[idx])) {
      count += arr[j + 2]
      edges++
    }
  }
  return { edges, count }
}
const familiar = ({ 1: name }) => known.has(name)
const anatomy = {
  mdn: origin.map((v) => [v[0], v[2]]),
  motors: targets.length,
  relay: premotor.length,
  excitatory: premotor.filter((q) => q[3] === 1).length,
  inhibitory: premotor.filter((q) => q[3] === -1).length,
  uncertain: premotor.filter((q) => abs(q[3]) !== 1).length,
  direct: connections('mdn>legMN'),
  input: connections('mdn>relay'),
  output: connections('relay>legMN'),
  knownInput: connections('mdn>relay', familiar),
  knownOutput: connections('relay>legMN', familiar),
}
const wired = (cell, mode) => {
  if (mode === 'direct') return false
  if (mode === 'noUncertain') return abs(cell[3]) === 1
  if (mode === 'previousTypes') return familiar(cell)
  if (mode === 'additional') return !familiar(cell)
  if (mode === 'noLBL40') return cell[1] !== 'LBL40'
  if (mode === 'no07B') return cell[1] !== 'IN07B010'
  return true
}
function project(side, mode, scale, level) {
  const drive = Float64Array.from(origin, (c) => (!side || side === c[2] ? level : 0))
  const mid = vec('relay')
  P['mdn>relay'](drive, mid)
  for (let i = 0; i < mid.length; i++) mid[i] = wired(premotor[i], mode) ? tanh(mid[i] / scale) : 0
  const current = vec('legMN')
  P['mdn>legMN'](drive, current)
  P['relay>legMN'](mid, current)
  const values = muscles.map(() => new Float64Array(6))
  for (const [k, cell] of targets.entries()) {
    const m = muscles.indexOf(cell[1])
    if (m < 0) continue
    const leg = 2 * cell[5] + cell[2] - 1
    assert.ok(leg >= 0 && leg < 6)
    values[m][leg] += current[k]
  }
  return { side, mode, scale, level, values: values.map((row) => Array.from(row, r)) }
}
const rows = []
for (const scale of [82.5, 165, 330])
  for (const level of [0.5, 1]) {
    for (const side of [1, 2, 0]) for (const mode of lossNames) rows.push(project(side, mode, scale, level))
  }
for (const u of rows) {
  const find = (key) =>
    rows.find((v) => v.scale === u.scale && v.level === u.level && v.side === u.side && v.mode === key)
  if (u.mode === 'all') {
    const old = find('previousTypes'),
      extra = find('additional'),
      direct = find('direct')
    for (const [j, a] of u.values.entries())
      for (const [k, b] of a.entries()) {
        assert.ok(abs(b - old.values[j][k] - extra.values[j][k] + direct.values[j][k]) < 3e-7)
      }
  }
}
const file = new URL('../results/life/retreat-motor.json', import.meta.url)
const doc = { anatomy, muscles, columns: ['T1-L', 'T1-R', 'T2-L', 'T2-R', 'T3-L', 'T3-R'], rows }
if (process.argv.includes('--check')) assert.deepEqual(doc, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(doc) + '\n')
console.log(JSON.stringify(anatomy))
for (const x of rows.filter(
  (u) => u.scale === 165 && u.level === 1 && ['all', 'previousTypes', 'noLBL40'].includes(u.mode),
)) {
  console.log(x.mode, x.side, ...x.values[0].slice(4))
}
