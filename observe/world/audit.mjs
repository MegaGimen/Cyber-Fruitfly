import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cells } from '../activity.mjs'

// Locate one chemical edge in the losslessly sorted MaleCNS row.
function evidence(graph, pre, post) {
  const { ptr, links } = graph
  let lo = ptr[pre],
    hi = ptr[pre + 1]
  while (lo < hi) {
    const j = (lo + hi) >>> 1
    if ((links[j] & 262143) < post) lo = j + 1
    else hi = j
  }
  return lo < ptr[pre + 1] && (links[lo] & 262143) === post ? links[lo] >>> 18 : 0
}
export async function initiationStats(graph) {
  const all = new Set(),
    pairs = new Set()
  let synapses = 0
  const tables = {}
  for (const stem of ['periphery', 'initiation', 'grooming', 'recovery', 'traction']) {
    const db = JSON.parse(await readFile(new URL('../../motor/' + stem + '.json', import.meta.url)))
    const { edges, cells: members, groups } = db
    let count = 0,
      total = 0
    for (const [idx, cell] of Object.entries(members)) {
      assert.equal(graph.ids[+idx], cell[0])
      assert.ok(Math.abs(graph.sign[+idx] - cell[3]) < 1e-6)
      all.add(+idx)
    }
    for (const [name, e] of Object.entries(edges)) {
      const [a, b] = name.split('>')
      assert.equal(e.length % 3, 0)
      for (let j = 0; j < e.length; j += 3) {
        const pre = groups[a][e[j + 1]],
          post = groups[b][e[j]],
          weight = e[j + 2]
        assert.equal(evidence(graph, pre, post), weight, [stem, name, pre, post].join(' '))
        assert.ok(weight > 0)
        count++
        total += weight
        const id = pre * graph.n + post
        if (!pairs.has(id)) {
          pairs.add(id)
          synapses += weight
        }
      }
    }
    tables[stem] = { cells: Object.keys(members).length, pairs: count, contacts: total }
    if (stem === 'traction') {
      const primary = JSON.parse(await readFile(new URL('../../motor/recovery.json', import.meta.url)))
      assert.deepEqual(groups.inter, primary.groups.inter)
      assert.deepEqual(groups.leg, primary.groups.leg)
      const known = groups.leg.filter((i) => members[i][7] === '15B')
      assert.deepEqual(
        [0, 2].map((s) => known.filter((i) => members[i][5] === s).length),
        [56, 51],
      )
      assert.deepEqual(
        [groups.legs.length, groups.pad.length, groups.inter.length, groups.leg.length],
        [139, 101, 119, 265],
      )
      const ids=Object.values(groups).flat()
      assert.equal(ids.length,new Set(ids).size)
      assert.deepEqual([count, total], [2819,20267])
    }
    if (stem === 'initiation') {
      assert.equal(groups.drive.length, 22)
      assert.ok(groups.drive.every((i) => !groups.long.includes(i)))
      assert.deepEqual(groups.upper.map((i) => members[i][4]).sort(), [10016, 10016, 10112, 10112])
      assert.ok(groups.legIN.every((i) => graph.sign[i] === -1))
    }
  }
  assert.equal(cells.length, new Set(cells).size)
  // Check the direct oral contacts separately. These are presynaptic
  // sensory neurons and postsynaptic motor neurons from the same male.
  const oral = JSON.parse(await readFile(new URL('../../motor/oral.json', import.meta.url)))
  const expected = {
    'bristle>spread': 216,
    'bristle>fill': 41,
    'pharynx>empty': 118,
    'pharynx>fill': 34,
    'pharynx>valve': 35,
  }
  assert.deepEqual(Object.keys(oral.edges).sort(), Object.keys(expected).sort())
  for (const [key, e] of Object.entries(oral.edges)) {
    const [a, b] = key.split('>')
    let count = 0
    for (let i = 0; i < e.length; i += 3) {
      const src = oral.groups[a][e[i + 1]],
        dst = oral.groups[b][e[i]]
      assert.equal(graph.ids[src], oral.cells[src][0])
      assert.equal(graph.ids[dst], oral.cells[dst][0])
      assert.ok(Math.abs(graph.sign[src] - oral.cells[src][3]) < 1e-6)
      assert.ok(graph.sensory[src] && graph.motor[dst])
      assert.equal(evidence(graph, src, dst), e[i + 2])
      count += e[i + 2]
    }
    assert.equal(count, expected[key])
  }
  console.log('Checked male oral contacts', expected)
  const thermal = JSON.parse(await readFile(new URL('../../motor/thermal.json', import.meta.url)))
  for (const [key, rows] of Object.entries(thermal.edges)) {
    const [a, b] = key.split('>')
    for (let i = 0; i < rows.length; i += 3) {
      const x = thermal.groups[a][rows[i + 1]],
        y = thermal.groups[b][rows[i]]
      assert.equal(evidence(graph, x, y), rows[i + 2])
      assert.equal(graph.ids[x], thermal.cells[x][0])
      assert.equal(graph.ids[y], thermal.cells[y][0])
      assert.ok(Math.abs(graph.sign[x] - thermal.cells[x][3]) < 1e-6)
    }
  }
  assert.deepEqual(
    thermal.groups.output.map((i) => thermal.cells[i][0]),
    [13936, 16084, 16264, 47019],
  )
  console.log('Checked rapid thermal projection graph')
  console.log('Subgraphs', tables)
  console.log('Union', all.size, pairs.size, synapses, 'mapped local responses', cells.length)
  return { tables, uniqueCells: all.size, uniquePairs: pairs.size, synapses }
}
