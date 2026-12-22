// Test local release sites under fixed sensory input and anatomical
// lesions. Each alternate row is collapsed back to original body IDs.
import { graph } from './native_node.mjs'
import { readout as groups } from './rivals.mjs'
import { withCompartments, arbors } from './arbors.mjs'
import { Antennae, evoked } from './antenna.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
import locations from './antenna_pose.json' with { type: 'json' }
import skeleton from '../results/unified/antenna/skeleton.json' with { type: 'json' }
import hemisphere from '../results/unified/antenna/hemisphere.json' with { type: 'json' }
import spatial from './da1_sites.json' with { type: 'json' }
const file = new URL('../results/unified/antenna/arbors.json', import.meta.url)
const mask = 262143,
  round = (n) => +n.toFixed(6)
const sets = { ...groups, ...arbors }
const keys = [
  'ORN_DA1',
  'ORN_DA1_L',
  'ORN_DA1_R',
  'ORN_DA1_unknown',
  'DA1_lPN_L',
  'DA1_lPN_R',
  'il3LN6',
  'il3LN6_L',
  'il3LN6_R',
  'M_lvPNm45',
  'M_lvPNm43',
  'DA1_vPN',
  'AL-AST1',
  'SS59911',
  'SS86900',
  'Tk',
  'AIP',
  'left',
  'right',
]
const spacing = Math.hypot(...locations.left.map((x, i) => x - locations.right[i]))
const readRow = (g, i) => g.arbors?.[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
function inspect(g, data) {
  let cells = 0,
    edges = 0,
    contacts = 0
  const n = graph.n
  const parent = (i) => (i < n ? i : data.parents[(i - n) >> 1])
  for (let i = 0; i < n; i++)
    if (g.arbors[i]) {
      const ref = new Map()
      for (const packed of readRow(graph, i)) ref.set(packed & mask, packed >>> 18)
      for (const x of [i, ...[n, n + 1, n + 2, n + 3].filter((j) => parent(j) === i)]) {
        assert.equal(graph.ids[i], g.ids[x])
        assert.equal(graph.sign[i], g.sign[x])
        for (const packed of readRow(g, x)) {
          const target = parent(packed & mask)
          const r = ref.get(target) - (packed >>> 18)
          assert.ok(r >= 0)
          if (r) ref.set(target, r)
          else ref.delete(target)
          edges++
          contacts += packed >>> 18
        }
      }
      assert.equal(ref.size, 0)
      cells++
    }
  return { cells, edges, contacts, total: g.computationalEdges }
}
const topologies = { spatial, skeleton, hemisphere }
const systems = {},
  audits = {}
for (const [method, layout] of Object.entries(topologies)) {
  const g = withCompartments(graph, layout)
  audits[method] = inspect(g, layout)
  systems[method] = g
}
function present(y, offset, name, direction) {
  const g = systems[name] ?? systems.spatial
  const n = new NerveCord(g, 0.275, 2000, 0.15)
  const nose = new Antennae(offset)
  nose.left = evoked(Math.hypot(0.5, y - direction * spacing * 0.5))
  nose.right = evoked(Math.hypot(0.5, y + direction * spacing * 0.5))
  const local = [...arbors.il3LN6_L, ...arbors.il3LN6_R]
  const kept = []
  const mute = { L: 'antennaL', R: 'antennaR' }
  const sensory = mute[name] ? { [mute[name]]: true } : {}
  if (name === 'silence') for (const i of [...local, ...groups.il3LN6]) n.silent[i] = 1
  if (name === 'feed' || name === 'inhibit') {
    const pre = name === 'feed' ? groups.ORN_DA1 : [...local, ...groups.il3LN6]
    const post = new Set(name === 'feed' ? local : groups.DA1_lPN)
    for (const i of pre) {
      const row = readRow(g, i)
      for (let j = 0; j < row.length; j++) {
        if (!post.has(row[j] & mask)) continue
        assert.ok(g.arbors[i])
        kept.push([row, j, row[j]])
        row[j] &= mask
      }
    }
    assert.ok(kept.length)
  }
  const counts = Object.fromEntries(keys.map((k) => [k, 0]))
  const first = {},
    pns = groups.DA1_lPN.map(() => 0)
  const cells = local.map(() => 0)
  let motor = 0
  try {
    for (let j = 0; j < 300; j++) {
      nose.drive(n, 0.01, sensory)
      n.advance()
      motor += n.efferent
      for (const name of keys) {
        for (const i of sets[name]) {
          const v = n.spikes[i]
          if (v) {
            counts[name] += v
            first[name] ??= (j + 1) * 10
          }
        }
      }
      groups.DA1_lPN.forEach((i, k) => {
        pns[k] += n.spikes[i]
      })
      local.forEach((i, k) => {
        cells[k] += n.spikes[i]
      })
    }
  } finally {
    for (const [row, j, value] of kept) row[j] = value
  }
  return {
    drive: [round(nose.left), round(nose.right)],
    contacts: kept.reduce((s, [, , v]) => s + (v >>> 18), 0),
    counts,
    first,
    pns,
    cells,
    motor,
  }
}
const cases = []
for (const x of [0, 0.23, 0.61]) cases.push([1.25, x])
for (const y of [0.8, 1.1, 1.6]) for (const x of [0.084, 0.322, 0.478, 0.759, 0.916]) cases.push([y, x])
const check = process.argv.includes('--check')
const path = process.env.CYBER_ARBOR_PROGRESS
const result = check
  ? JSON.parse(await readFile(file))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(path))
    : { audits, cases, rows: [] }
assert.deepEqual(result.cases, cases)
assert.deepEqual(result.audits, audits)
for (const [i, [y, x]] of cases.entries()) {
  if (check && ![0, 4, 12].includes(i)) continue
  if (!check && i < result.rows.length) continue
  const rows = {}
  const arms = ['spatial', 'silence', 'feed', 'inhibit', 'skeleton', 'hemisphere', 'restore']
  if (y === 1.25) arms.push('L', 'R')
  for (const k of arms) {
    const L = present(y, x, k, 1),
      R = present(y, x, k, -1)
    const contra = { L: R.counts.il3LN6_L - L.counts.il3LN6_L, R: L.counts.il3LN6_R - R.counts.il3LN6_R }
    const ipsi = { L: L.counts.DA1_lPN_L - R.counts.DA1_lPN_L, R: R.counts.DA1_lPN_R - L.counts.DA1_lPN_R }
    rows[k] = { L, R, contra, ipsi }
    if (k === 'silence') for (const r of [L, R]) assert.equal(r.counts.il3LN6_L + r.counts.il3LN6_R, 0)
    if (k === 'feed') assert.equal(L.contacts, 8350)
    if (k === 'restore') assert.deepEqual(rows.spatial, rows.restore)
  }
  const row = { y, x, rows }
  if (check) assert.deepEqual(row, result.rows[i])
  else {
    result.rows.push(row)
    if (path) {
      await writeFile(path + '.part', JSON.stringify(result))
      await rename(path + '.part', path)
    }
  }
  console.log(i, y, x, ...arms.map((k) => [rows[k].ipsi.L, rows[k].ipsi.R].join('/')))
}
assert.equal(result.rows.length, cases.length)
if (!check) await writeFile(file, JSON.stringify(result) + '\n')
