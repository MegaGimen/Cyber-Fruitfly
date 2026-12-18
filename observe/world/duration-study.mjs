// Paired size control. Keep the plane, remove its enclosing vertical
// surfaces and canopy. Neither arm introduces a stimulus or motor change.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { trial } from './study.mjs'
import { pilotSeeds } from './protocols.mjs'
import { loadGraph, loadRuntime } from './node.mjs'
import flight from '../../motor/projections.json' with { type: 'json' }
import initiation from '../../motor/initiation.json' with { type: 'json' }
import cells from '../../results/world/flight-pools.json' with { type: 'json' }

const root = new URL('../../results/world/', import.meta.url)
const file = new URL('duration.json', root)
const read = async (path) => JSON.parse(await readFile(path))
const save = async (path, data) => writeFile(path, JSON.stringify(data) + '\n')
const seeds = [495, ...pilotSeeds]
const original = new Map(
  (await read(new URL('twitch.json', root)))
    .filter((r) => r.trial === 'scene-4' || pilotSeeds.some((s) => r.trial === 'free-' + s))
    .map((r) => [r.seed, r]),
)
assert.equal(original.size, seeds.length)
const tests = seeds.flatMap((seed) =>
  ['room', 'floor'].map((space) => ({ scene: 4, seed, space, steps: 1200, grip: 'feedback', tdt: true })),
)
const mean = (x) => x.reduce((v, n) => v + n, 0) / x.length
const columns = [
  'heightMm',
  'supported',
  'boundary',
  'stroke',
  'footLoad',
  'front',
  'surface',
  'reach',
  'arrest',
  'arousal',
  'habituation',
  'initiative',
  'tonic',
  'drive',
  'power',
  'airForceZ',
  'OA',
  'PAM13',
  'PAM14',
  'MBON10',
  'wingDN',
  'ascending',
  'horizontalMm',
  'up',
]

function anatomy(graph) {
  const p = { OA: initiation.groups.oct }
  for (const [type, ids] of Object.entries(cells)) p[type] = ids.map((id) => graph.ids.indexOf(id))
  p.wingDN = [...flight.groups.drive, ...flight.groups.boost]
  p.ascending = flight.groups.moon
  p.exploration = initiation.groups.drive
  const stats = {}
  for (const [type, rows] of Object.entries(p)) {
    assert.ok(rows.length && rows.every((i) => i >= 0 && i < graph.n))
    stats[type] = {
      n: rows.length,
      body: rows.map((i) => graph.ids[i]),
      positive: rows.filter((i) => graph.sign[i] > 0).length,
      negative: rows.filter((i) => graph.sign[i] < 0).length,
    }
  }
  const edges = {}
  for (const src of ['OA', 'PAM13', 'PAM14', 'MBON10']) {
    for (const dst of src === 'OA'
      ? ['PAM13', 'PAM14']
      : src.startsWith('PAM')
        ? ['MBON10']
        : ['wingDN', 'exploration']) {
      const receivers = new Set(p[dst])
      const from = new Set(),
        to = new Set()
      let contacts = 0,
        links = 0
      for (const i of p[src])
        for (let j = graph.ptr[i]; j < graph.ptr[i + 1]; j++) {
          const k = graph.links[j] & 262143
          if (receivers.has(k)) {
            contacts += graph.links[j] >>> 18
            links++
            from.add(i)
            to.add(k)
          }
        }
      edges[src + '>' + dst] = { links, contacts, from: from.size, to: to.size }
    }
  }
  // Exhaustive two-hop search for the same two downstream candidate groups.
  // Keep even single-contact edges. Report threshold sensitivity separately.
  const via = {}
  for (const name of ['wingDN', 'exploration']) {
    const targets = new Set(p[name]),
      paths = []
    for (const i of p.MBON10)
      for (let k = graph.ptr[i]; k < graph.ptr[i + 1]; k++) {
        const a = graph.links[k],
          j = a & 262143
        if (i === j || targets.has(j)) continue
        for (let l = graph.ptr[j]; l < graph.ptr[j + 1]; l++) {
          const b = graph.links[l],
            dest = b & 262143
          if (targets.has(dest) && dest !== i)
            paths.push([graph.ids[i], graph.ids[j], graph.ids[dest], a >>> 18, b >>> 18])
        }
      }
    via[name] = paths
  }
  return { p, stats, edges, via }
}
function measure(runtime, test, p) {
  const frames = []
  const result = trial(
    runtime,
    test,
    (w) => {
      assert.equal(w.enclosed, test.space === 'room')
      const a = w.flies[0],
        b = a.brain,
        u = b.wings,
        f = b.environment.flight,
        m = a.physical,
        s = m.stimulus
      const spikes = (indices) => indices.reduce((v, i) => v + a.cord.core.spikes[i], 0)
      const row = [
        m.thZ,
        +!!m.support,
        +!!m.rim,
        a.body.stroke,
        s.foot,
        s.front,
        s.surface,
        u.reach,
        u.arrest,
        f.oa,
        f.habituation,
        f.output,
        u.tonic,
        mean(u.drive),
        b.power,
        m.airForce[2],
        spikes(p.OA),
        spikes(p.PAM13),
        spikes(p.PAM14),
        spikes(p.MBON10),
        spikes(p.wingDN),
        spikes(p.ascending),
        m.travel,
        m.up,
      ]
      assert.ok(row.every(Number.isFinite))
      frames.push(row.map((v) => +v.toFixed(6)))
    },
    {
      subframes: false,
      customize: (w) => {
        assert.ok(w.enclosed && !w.food.length && !w.lure && !w.threat && !w.boxes?.length)
        if (test.space === 'floor') w.enclosed = false
      },
    },
  )
  return { ...result, frames }
}
function checkRun(row, test) {
  for (const [k, v] of Object.entries(test)) assert.equal(row[k], v)
  const normal = original.get(row.seed)
  assert.deepEqual(row.environment, normal.environment)
  assert.deepEqual(row.stimulus, [])
  assert.ok(!row.cut && !row.bodyOnly && row.animals.length === 1)
  const fly = row.animals[0]
  assert.ok(fly.cns.spikes > 0)
  if (row.space === 'room') {
    assert.equal(row.poseDigest, normal.poseDigest)
    assert.deepEqual(row.animals, normal.animals)
  } else {
    assert.equal(fly.rimTicks, 0)
    assert.ok(
      row.frames.every((x) => x[columns.indexOf('front')] === 0 && x[columns.indexOf('surface')] === 0),
    )
  }
  assert.equal(row.frames.length, row.steps)
  for (const r of row.frames) assert.ok(r.length === columns.length && r.every(Number.isFinite))
  assert.equal(row.frames.filter((r) => r[columns.indexOf('boundary')]).length, fly.rimTicks)
  assert.equal(row.frames.filter((r) => r[columns.indexOf('up')] < 0).length, fly.invertedTicks)
  assert.equal(
    fly.airTicks,
    fly.flights.reduce((s, e) => s + e.air, 0),
  )
}
function check(data) {
  assert.deepEqual(data.columns, columns)
  for (const [type, ids] of Object.entries(cells)) assert.deepEqual(data.stats[type].body, ids)
  assert.equal(data.stats.MBON10.negative, cells.MBON10.length)
  assert.equal(data.edges['PAM13>MBON10'].contacts + data.edges['PAM14>MBON10'].contacts, 377)
  assert.equal(data.edges['OA>PAM13'].contacts + data.edges['OA>PAM14'].contacts, 34)
  assert.equal(data.edges['MBON10>wingDN'].contacts + data.edges['MBON10>exploration'].contacts, 0)
  assert.equal(data.rows.length, tests.length)
  data.rows.forEach((r, i) => checkRun(r, tests[i]))
  for (const space of ['room', 'floor']) {
    const group = data.rows.filter((r) => r.space === space)
    const bouts = group.flatMap((r) => r.animals[0].flights)
    console.log(
      space,
      group.length,
      'runs',
      bouts.length,
      'bouts',
      'air',
      bouts.reduce((s, f) => s + f.air, 0) / 100,
      'longest',
      Math.max(0, ...bouts.map((f) => f.air)) / 100,
    )
  }
}
if (process.argv.includes('--check')) {
  const stored = await read(file)
  check(stored)
  const { stats, edges, via } = anatomy(await loadGraph())
  assert.deepEqual({ stats, edges, via }, { stats: stored.stats, edges: stored.edges, via: stored.via })
} else {
  const cache = process.env.TRIAL_DIR
  if (cache) await mkdir(cache, { recursive: true })
  const runtime = await loadRuntime(true)
  const { p, stats, edges, via } = anatomy(runtime.graph)
  const rows = []
  for (const test of tests) {
    const path = cache && resolve(cache, test.seed + '-' + test.space + '.json')
    let row
    if (path && process.argv.includes('--resume')) {
      try {
        row = await read(path)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    if (!row) {
      row = measure(runtime, test, p)
      if (path) await save(path, row)
    }
    checkRun(row, test)
    rows.push(row)
    const a = row.animals[0]
    console.log(row.seed, row.space, a.takeoffs, 'bouts', a.airTicks / 100, 's', a.invertedTicks, 'inverted')
  }
  const data = { stats, edges, via, columns, rows }
  check(data)
  await save(file, data)
}
