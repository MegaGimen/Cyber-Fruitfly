// Direct current injection for diagnostics only. This module is never
// imported by the observation room. No membrane potential drives a muscle.
import { graph } from './native_node.mjs'
import { groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import info from '../results/unified/native/anatomy.json' with { type: 'json' }
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const byId = new Map(Array.from(graph.ids, (id, j) => [id, j]))
const probes = {
  DA1: groups.DA1_lPN,
  DL3: groups.DL3_lPN,
  ...Object.fromEntries(
    Object.entries(info.candidateRelays.DA1_lPN).map(([key, v]) => ['to' + key, v.map((id) => byId.get(id))]),
  ),
  Tk: groups.Tk,
  AIP: groups.AIP,
  DNpe050: groups.DNpe050,
  DNp60: groups.DNp60,
  wing: [...groups.left, ...groups.right],
}
function pulse(drive, silence) {
  const n = new NerveCord(graph, 0.275, 2000, 0.15)
  const stats = Object.fromEntries(
    Object.keys(probes).map((k) => [k, { spikes: 0, peak: -52, responders: new Set() }]),
  )
  for (const k of silence) for (const i of probes[k]) n.silent[i] = 1
  for (let t = 0; t < 300; t++) {
    for (const i of groups.ORN_DA1) n.inject(i, t < 200 ? drive : 0)
    n.advance(10)
    for (const [k, ids] of Object.entries(probes)) {
      const q = stats[k]
      for (const i of ids) {
        q.peak = Math.max(q.peak, n.voltage(i))
        q.spikes += n.spikes[i]
        if (n.spikes[i]) q.responders.add(graph.ids[i])
      }
    }
  }
  for (const q of Object.values(stats)) {
    q.peak = +q.peak.toFixed(4)
    q.responders = [...q.responders].sort((a, b) => a - b)
  }
  return { drive, silence, stats }
}
const file = new URL('../results/unified/native/probe.json', import.meta.url)
const rows = [0, 10, 16, 25, 35].map((x) => pulse(x, []))
rows.push(pulse(25, ['DA1']), pulse(25, ['toTk', 'toAIP']))
assert.ok(rows[0].stats.DA1.spikes === 0 && rows[3].stats.DA1.spikes > 0 && rows[5].stats.DA1.spikes === 0)
for (const r of rows)
  console.log(
    r.drive,
    r.silence,
    Object.values(r.stats)
      .map((q) => q.spikes + '/' + q.peak)
      .join(' '),
  )
if (process.argv.includes('--check')) assert.deepEqual(rows, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(rows, null, 2) + '\n')
