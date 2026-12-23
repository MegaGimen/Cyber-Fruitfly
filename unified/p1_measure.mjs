// Observer of arriving spike events, with an independent paired EPSP/IPSP
// reconstruction at 0.1 ms. Uses the unmodified membrane, threshold and CSR.
import { graph } from './native_node.mjs'
import { withCompartments } from './arbors.mjs'
import { readout } from './rivals.mjs'
import { LensRoom } from '../radial/active.mjs'
import { release } from '../radial/scenes.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from './nerve_readout.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const ref = new URL('../results/unified/', import.meta.url).pathname
const rooms = JSON.parse(readFileSync(ref + 'radial/room.json'))
const bridge = process.argv.includes('--bridge')
const path = ref + (bridge ? 'thirst/activity.json' : 'central/current.json'),
  partial = process.env.CYBER_CENTRAL ?? path + '.partial'
const check = process.argv.includes('--check')
const plan = [
  'orchard',
  'hungry',
  'thirst',
  'court',
  'rivals',
  'scentMM',
  'scentBare',
  'scentMF',
  'scentAdded',
  'contactA',
  'contactB',
  'contactC',
  'contactD',
]
const g = withCompartments(graph),
  mask = 262143
assert.equal(readout.pC1cluster.length, 148)
const types = new Map(
  readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((k) => {
      const v = k.trim().split(',')
      return [Number(v[1]), v.slice(3).join(',') || '?']
    }),
)
const type = (i) => types.get(g.ids[i])
const extended = new Set([
  'GNG101',
  'SMP745',
  'AstA1',
  '5thsLNv_LNd6',
  'oviIN',
  'NPFL1-I',
  'AN05B096',
  'AN09B018',
  'AN05B100',
  'SMP712m',
  'SMP714m',
  'ICL010m',
  'SIP128m',
  'SMP082',
  'SMP176',
  'SMP081',
  'SMP253',
  'SMP589',
  'pC1x_a',
  'pC1x_b',
  'pC1x_c',
  'pC1x_d',
])
const ids = bridge
  ? Array.from({ length: graph.n }, (_, i) => i).filter((i) => extended.has(type(i)))
  : readout.pC1cluster
if (bridge) {
  assert.deepEqual(new Set(ids.map(type)), extended)
  const x = ids.filter((i) => type(i).startsWith('pC1x_'))
  assert.equal(x.length, 8)
  assert.deepEqual(new Set(x.filter((i) => type(i) !== 'pC1x_c')), new Set(readout.SS59911))
  assert.ok(x.every((i) => !readout.pC1cluster.includes(i)))
}
const vec = () => new Float64Array(ids.length)
const tags = new Int32Array(g.n).fill(-1)
for (const [j, i] of ids.entries()) {
  if (!bridge) assert.match(type(i), /^pC1_/)
  assert.ok(!g.motor[i] && !g.sensory[i])
  tags[i] = j
}
const routes = Array(g.n)
let wires = 0,
  contacts = 0
for (let i = 0; i < g.n; i++) {
  const local = g.arbors?.[i]
  const edges = local ?? g.links
  const first = local ? 0 : g.ptr[i],
    end = local ? local.length : g.ptr[i + 1]
  for (let k = first; k < end; k++) {
    const j = tags[edges[k] & mask]
    if (j < 0) continue
    const m = edges[k] >>> 18
    const gate = g.terminalPolarity?.[i]?.[k - first] ?? 1
    ;(routes[i] ??= []).push({ j, m, sign: g.sign[i] * gate })
    wires++
    contacts += m
  }
}
const av = Math.exp(-0.005),
  ag = Math.exp(-0.02),
  kappa = (av - ag) / 3
const round = (x) => +x.toFixed(9) + 0
class Observer extends NerveCord {
  constructor() {
    super(g, 0.275, 2000, 0.15)
    for (const key of [
      'plus',
      'minus',
      'pg',
      'mg',
      'pgMax',
      'mgMax',
      'high',
      'low',
      'net',
      'input',
      'arrival',
      'total',
      'pulse',
    ])
      this[key] = vec()
    this.bundles = new Map()
    this.error = 0
    this.validSamples = 0
    this.frame = new Uint16Array(g.n)
    this.touched = new Uint32Array(g.n)
  }
  advance(steps) {
    const { frame, touched, plus, minus, pg, mg, pgMax, mgMax, high, low, pulse } = this
    let fired = 0,
      seen = 0,
      inputs = 0,
      outputs = 0,
      visited = 0
    for (let i = 0; i < steps; i++) {
      const clock = this.clock
      for (let j = 0; j < ids.length; j++) {
        const dst = ids[j]
        if (this.refractory[dst] <= 1) {
          plus[j] = av * plus[j] + kappa * pg[j]
          minus[j] = av * minus[j] + kappa * mg[j]
          pg[j] *= ag
          mg[j] *= ag
        }
        high[j] = Math.max(high[j], plus[j] + minus[j])
        low[j] = Math.min(low[j], plus[j] + minus[j])
        pgMax[j] = Math.max(pgMax[j], plus[j])
        mgMax[j] = Math.min(mgMax[j], minus[j])
      }
      for (let j = 0; j < this.pending[clock % this.pending.length]; j++) {
        const src = this.queue[(this.head + j) % this.queue.length],
          row = routes[src]
        if (!row) continue
        const rate = this.gain * (1 - this.used[src] * Math.exp(-(clock - this.emission[src]) / 1400))
        let rec = this.bundles.get(src)
        if (!rec) {
          rec = {
            cell: g.ids[src],
            i: src,
            type: type(src),
            events: 0,
            edges: 0,
            synapses: 0,
            positive: 0,
            negative: 0,
            first: clock,
          }
          this.bundles.set(src, rec)
        }
        rec.events++
        for (const dest of row) {
          const k = dest.j,
            dst = ids[k]
          if (this.refractory[dst] > 1 || this.silent[dst]) continue
          const amount = rate * dest.m * dest.sign * this.efficacy[dst]
          if (amount > 0) {
            pg[k] += amount
            rec.positive += amount
          } else {
            mg[k] += amount
            rec.negative += amount
          }
          this.arrival[k]++
          this.input[k] += Math.abs(amount)
          rec.edges++
          rec.synapses += dest.m
        }
      }
      fired += super.advance(1)
      inputs += this.afferents
      outputs += this.efferent
      visited += this.visited
      for (let j = 0; j < this.nEmitted; j++) {
        const index = this.emitted[j]
        if (!frame[index]) touched[seen++] = index
        frame[index]++
        const dst = tags[index]
        if (dst >= 0) {
          pulse[dst]++
          plus[dst] = minus[dst] = pg[dst] = mg[dst] = 0
        }
      }
    }
    this.nEmitted = seen
    for (let j = 0; j < seen; j++) {
      const i = touched[j]
      this.emitted[j] = i
      this.spikes[i] = frame[i]
      frame[i] = 0
    }
    this.fired = fired
    this.afferents = inputs
    this.efferent = outputs
    this.visited = visited
    for (let i = 0; i < ids.length; i++) {
      const idx = ids[i]
      assert.equal(this.current[idx], 0)
      const delta = membrane(this, idx) + 52
      this.error = Math.max(this.error, Math.abs(delta - plus[i] - minus[i]))
      this.validSamples++
    }
    return fired
  }
  summary() {
    const cells = ids.map((i, j) => ({
      body: g.ids[i],
      type: type(i),
      fanIn: g.fanIn[i],
      arrivals: this.arrival[j],
      input: round(this.input[j]),
      high: round(this.high[j]),
      low: round(this.low[j]),
      up: round(this.pgMax[j]),
      down: round(this.mgMax[j]),
      pulses: this.pulse[j],
    }))
    const sources = Array.from(this.bundles.values(), (r) => ({
      ...r,
      positive: round(r.positive),
      negative: round(r.negative),
    }))
    sources.sort((a, b) => b.positive - b.negative - a.positive + a.negative)
    assert.ok(this.error < 1e-4)
    return {
      samples: this.validSamples,
      error: this.error,
      cells,
      sources,
      high: round(Math.max(...this.high)),
      low: round(Math.min(...this.low)),
      fired: this.pulse.reduce((a, b) => a + b, 0),
      targets: cells.filter((k) => k.arrivals > 0).length,
    }
  }
}
function run(key) {
  const w = new LensRoom(release(key))
  const targets = []
  for (const [j, a] of w.flies.entries())
    if (a.sex === 'M') {
      const n = new Observer()
      a.rival.core = n
      a.rival.photo = new Float32Array(body.eyes.reduce((a, b) => a + b.idx.length, 0))
      targets.push({ a, j, n, touches: 0, song: 0, p1: 0, trace: [] })
    }
  const gt = rooms.find((q) => q.id === key)
  let count = 0
  for (let j = 1; j <= 450; j++) {
    w.step()
    for (const r of targets) {
      const { a, n } = r
      r.p1 = Math.max(r.p1, a.brain.P1)
      r.song += +(a.muscle.song > 0.2)
      r.touches += +(a.stimulus.sites.length > 0)
      if (j % 10 === 0)
        r.trace.push([
          w.ms,
          round(a.brain.P1),
          a.rival.sum.VA1v_adPN,
          a.rival.sum.pC1cluster,
          round(Math.max(...ids.map((i) => membrane(n, i) + 52))),
        ])
    }
    if (j % 50 === 0) {
      const f = gt.poses.find((q) => q[0] === w.ms)
      for (const [i, a] of w.flies.entries()) {
        const z = [
          a.x,
          a.y,
          a.z,
          a.yaw,
          a.stats.foodNL,
          a.stats.waterNL,
          a.thorax.air.total,
          a.rival.sum.VA1v_adPN ?? 0,
          a.rival.sum.pC1cluster ?? 0,
        ].map((k) => +k.toFixed(8) + 0)
        assert.deepEqual(z, f[i + 1].slice(0, 9), [key, i, j].join('/'))
        count++
      }
    }
  }
  return {
    key,
    matches: count,
    actors: targets.map(({ a, j, n, ...rest }) => ({
      ...rest,
      p1: round(rest.p1),
      index: j,
      ...n.summary(),
      counts: { ...a.rival.sum },
    })),
  }
}
const data = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(partial))
    : { wires, contacts, sources: routes.filter(Boolean).length, rows: [] }
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(data) + '\n')
  renameSync(p + '.tmp', p)
}
assert.equal(data.sources, routes.filter(Boolean).length)
assert.equal(data.contacts, contacts)
assert.equal(data.wires, wires)
for (const [j, k] of plan.entries()) {
  if (!data.rows[j]) {
    assert.ok(!check)
    data.rows.push(run(k))
    save(partial)
  }
  const t = data.rows[j]
  assert.equal(t.key, k)
  if (check && (j === 0 || j === 9 || process.argv.includes('--all'))) assert.deepEqual(run(k), t)
  for (const q of t.actors)
    console.log(
      j,
      k,
      q.index,
      q.targets,
      q.sources.length,
      q.high,
      q.low,
      q.fired,
      q.touches,
      q.song,
      q.error,
    )
}
assert.equal(data.rows.length, plan.length)
if (!check) save(path)
