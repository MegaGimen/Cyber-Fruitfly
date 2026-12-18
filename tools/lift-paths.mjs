// Extract candidate proprioceptive inputs to the takeoff circuit from the
// shipped complete graph. No spatial or behavioural training data are used.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import m from '../motor/projections.json' with { type: 'json' }
import { loadGraph } from '../observe/world/node.mjs'

const path = new URL('../motor/jump-map.json', import.meta.url)
export function liftPaths(graph) {
  const select = (group, test) => m.groups[group].filter((i) => test(m.cells[i]))
  const mid = (c) => c[5] === 1
  const groups = {
    wingCS: m.groups.wingCS,
    upper: select('raise', (c) => c[1] === 'AN19B001'),
    tarsal: select('contact', mid),
    legSense: select('legCS', mid),
    gfc: m.groups.gfc,
    jump: m.groups.jump,
    rotator: select('legMN', (c) => mid(c) && c[1].includes('rotator')),
  }
  const edges = {}
  const cells = {}
  for (const ids of Object.values(groups)) {
    for (const i of ids) {
      const c = m.cells[i]
      assert.equal(c[0], graph.ids[i])
      assert.ok(Math.abs(c[3] - graph.sign[i]) < 1e-6)
      assert.ok([1, 2].includes(c[2]))
      cells[i] = c
    }
  }
  const stats = {}
  function link(from, to) {
    const key = from + '>' + to
    const rows = (edges[key] = [])
    const dest = new Map(groups[to].map((id, j) => [id, j]))
    let total = 0
    for (const [i, id] of groups[from].entries())
      for (let t = graph.ptr[id]; t < graph.ptr[id + 1]; t++) {
        const x = graph.links[t]
        const j = dest.get(x & 262143)
        if (j === undefined) continue
        rows.push(j, i, x >>> 18)
        total += x >>> 18
      }
    stats[key] = [rows.length / 3, total]
  }
  link('wingCS', 'upper')
  for (const k of ['upper', 'tarsal', 'legSense']) link(k, 'gfc')
  link('gfc', 'jump')
  link('gfc', 'rotator')
  link('upper', 'rotator')
  return { cells, groups, edges, stats }
}

export async function verifyLiftPaths(graph) {
  const fresh = liftPaths(graph)
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), fresh)
  assert.deepEqual(fresh.stats['upper>gfc'], [26, 373])
  assert.deepEqual(fresh.stats['gfc>jump'], [12, 481])
  console.log('Checked takeoff sensory contacts', fresh.stats)
}

if (import.meta.main) {
  const graph = await loadGraph()
  if (process.argv.includes('--write')) await writeFile(path, JSON.stringify(liftPaths(graph)) + '\n')
  await verifyLiftPaths(graph)
}
