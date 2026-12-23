// Read, then independently replay the same receptor currents. No actuator
// accepts these replays. Earliest crossings can be decomposed before reset,
// including the transmitter multiplier at arrival rather than emission time.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { assay } from './assay.mjs'
import { bind, validate } from '../sap/whole.mjs'
import { view, indices, sugar, type } from '../sap/domain.mjs'
const d = new URL('../results/unified/meniscus/', import.meta.url).pathname
const check = process.argv.includes('--check')
const chain = process.argv.includes('--chain')
const source = existsSync(d + 'whole.json') ? d + 'whole.json' : process.env.CYBER_ECHO_RECORD
const ref = JSON.parse(readFileSync(source))
const g = withCompartments(graph)
validate(g)
const tag = new Map(Array.from(indices, (i, j) => [i, j]))
const raw = readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
const identity = (i) => {
  const tok = raw[Math.min(i, graph.n - 1) + 1].trim().split(',')
  if (i >= graph.n) return [i, g.ids[i], 'local', 'il3LN6']
  assert.equal(+tok[1], g.ids[i])
  return [i, g.ids[i], tok[2], tok.slice(3).join(',')]
}
const hash = () => createHash('sha256')
const round = (x) => +x.toFixed(7) + 0
const id = (k, small) => (small ? indices[k] : k)
const names = ['MN7', 'MN8', 'MN6', 'MN9', 'MN4a', 'MN4b', 'GNG143', 'GNG108', 'GNG232', 'GNG588']
const targets = names.flatMap((y) => type(y))
if (chain) {
  const other = []
  for (let k = 0; k < indices.length; k++) if (!targets.includes(k) && !view().sensory[k]) other.push(k)
  targets.push(...other)
}
function register(small) {
  const link = ref.find((x) => x.arm === (small ? 'core' : 'anatomy')).t
  const stimulus = hash(),
    inputs = []
  let n
  const setup = (w) => {
    const a = w.flies[0]
    if (!small) bind(a, g)
    n = a.palate.primary.brain
  }
  const observer = (w) => {
    const p = w.flies[0].palate.primary
    const cord = small ? n : n.cns
    const drive = p.sensory.map((i) => [indices[i], cord.current[small ? i : indices[i]]])
    const signs = sugar.map((i) => [indices[i], cord.graph.sign[small ? i : indices[i]]])
    stimulus.update(JSON.stringify([w.ms, ...p.rank, ...p.weights]))
    inputs.push({ drive, signs })
  }
  const body = assay(link.q.params, { setup, observer, steps: chain ? 55 : 450 })
  if (chain) {
    assert.deepEqual(
      body.series,
      link.q.series.filter((r) => r[0] <= 550),
    )
    for (const [k, t] of Object.entries(link.q.first)) if (t <= 550) assert.equal(body.first[k], t)
  } else {
    assert.deepEqual(body, link.q)
    assert.equal(stimulus.digest('hex'), link.stimulus)
  }
  return inputs
}
function repeat(inputs, small, own, steps, links = null) {
  const graph = small ? view() : g
  const network = { ...graph, sign: graph.sign.slice() }
  if (links) network.terminalPolarity = links
  const n = new NerveCord(network)
  const tally = new Uint32Array(graph.n),
    tail = new Uint32Array(graph.n)
  const memo = new Map()
  const watch = targets.map((j) => ({
    j,
    i: small ? j : indices[j],
    first: null,
    max: 0,
    at: 0,
    peakBefore: 0,
  }))
  const index = (i) => (small ? tag.get(i) : i)
  const seen = hash()
  let total = 0,
    last = 0
  const signals = []
  for (let step = 0; step < steps; step++) {
    const { drive, signs } = inputs[step]
    for (const [i, x] of signs) network.sign[index(i)] = x
    for (const [i, x] of drive) n.inject(index(i), x)
    const counts = new Map()
    let size = step < 55 ? 1 : 100
    for (let k = 0; k < 100; k += size) {
      const t = n.clock
      total += n.advance(size)
      if (n.fired) last = t + size
      for (let j = 0; j < n.nEmitted; j++) {
        const i = n.emitted[j],
          a = n.spikes[i]
        counts.set(i, (counts.get(i) ?? 0) + a)
        tally[i] += a
        if (step >= 400) tail[i] += a
        if (size === 1) {
          assert.equal(a, 1)
          if (!memo.has(i)) memo.set(i, [])
          memo.get(i).push(t)
        }
      }
      if (size === 1)
        for (const w of watch) {
          if (w.first != null) continue
          if (n.spikes[w.i]) {
            w.first = t
            continue
          }
          const v = membrane(n, w.i) + 52
          if (v > w.max) {
            w.max = v
            w.at = t
          }
          w.peakBefore = v
        }
    }
    seen.update(Buffer.from(Uint32Array.from(counts, ([j, v]) => j + v * 262144).buffer))
    if (step >= 20 && step < 55) signals.push([(step + 1) * 10, ...watch.map((w) => counts.get(w.i) ?? 0)])
  }
  const emitted = seen.digest('hex')
  if (own) {
    const expected = ref.find((q) => q.arm === (small ? 'core' : 'anatomy')).t
    assert.equal(total, expected.spikes)
    assert.equal(emitted, expected.emitted)
  }
  const edge = (i) => network.arbors?.[i] ?? network.links.subarray(network.ptr[i], network.ptr[i + 1])
  const peers = new Map(watch.map((w) => [w.i, []]))
  for (const [i, times] of memo) {
    const row = edge(i)
    for (let j = 0; j < row.length; j++) {
      const v = row[j] & 262143
      if (!peers.has(v)) continue
      const count = (row[j] >>> 18) * (links?.[i]?.[j] ?? 1)
      if (count) peers.get(v).push({ i, count, times })
    }
  }
  const at = (i, t) => {
    const list = []
    let sum = 0
    for (const q of peers.get(i)) {
      let val = 0
      const src = id(q.i, small)
      const arrivals = []
      for (const spike of q.times) {
        const arrival = spike + 18,
          k = t - arrival
        if (k <= 0) break
        const sign = inputs[Math.floor(arrival / 100)].signs.find((z) => z[0] === src)?.[1] ?? g.sign[src]
        val += (0.275 * sign * q.count * (Math.exp(-0.005 * k) - Math.exp(-0.02 * k))) / 3
        arrivals.push(arrival)
      }
      if (val) {
        list.push({ src: identity(src), n: q.count, delta: round(val), arrivals })
        sum += val
      }
    }
    list.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
    return { time: t, total: round(sum), list }
  }
  const nodes = watch.map((w) => {
    const when = w.first ?? w.at
    const detail = at(w.i, when)
    const prior = w.first == null ? null : at(w.i, w.first - 1).total
    if (w.first == null) assert.ok(Math.abs(w.max - detail.total) < 0.0003, [w.i, w.max, detail.total])
    else {
      assert.ok(detail.total >= 7 - 0.0003 && prior <= 7 + 0.0003, [w.i, when, detail.total, prior])
      assert.ok(Math.abs(prior - w.peakBefore) < 0.0003)
    }
    return {
      target: identity(indices[w.j]),
      first: w.first,
      peak: round(w.max),
      peakAt: w.at,
      prior,
      detail,
      n: tally[w.i],
      ...(chain ? { events: memo.get(w.i) ?? [] } : {}),
    }
  })
  const sustained = []
  for (let i = 0; i < tail.length; i++)
    if (tail[i])
      sustained.push({
        cell: identity(id(i, small)),
        sign: graph.sign[i],
        last500: tail[i],
        n: tally[i],
        first: memo.get(i)?.[0] ?? null,
      })
  sustained.sort((a, b) => b.last500 - a.last500)
  const late = sustained.reduce((s, q) => s + q.last500, 0)
  console.log(
    'replay',
    small,
    own,
    total,
    late,
    sustained.length,
    'MN7',
    ...nodes.filter((x) => x.target[3] === 'MN7').map((v) => [v.first, v.peak, v.n]),
    'tail',
    sustained.slice(0, 3).map((v) => [v.cell[3], v.last500]),
  )
  return { total, emitted, last, late, sustained, nodes, signals }
}
const a = register(true)
globalThis.gc?.()
const b = register(false)
globalThis.gc?.()
const diff = a.findIndex((row, i) => JSON.stringify(row) !== JSON.stringify(b[i]))
assert.ok(diff >= 0)
const result = chain
  ? { diff: diff * 10, primary: repeat(a, true, false, 55), outside: repeat(b, false, false, 55) }
  : {
      diff: diff * 10,
      primary: repeat(a, true, true, 450),
      outside: repeat(b, false, true, 450),
      fixedLocal: repeat(a, false, false, 55),
      fixedFull: repeat(b, true, false, 55),
    }
if (chain) {
  const archive = JSON.parse(readFileSync(d + 'recurrent.json'))
  assert.equal(archive.diff, result.diff)
  const changed = []
  for (const key of ['primary', 'outside']) {
    const expected = archive[key]
    const row = result[key]
    for (let j = 0; j < expected.nodes.length; j++) {
      const { events, n, ...obs } = row.nodes[j]
      const { n: discard, ...ex } = expected.nodes[j]
      assert.deepEqual(obs, ex)
    }
    assert.deepEqual(
      row.signals.map((v) => v.slice(0, expected.nodes.length + 1)),
      expected.signals,
    )
  }
  for (const [j, x] of result.primary.nodes.entries()) {
    const y = result.outside.nodes[j]
    assert.deepEqual(y.target, x.target)
    for (let k = 0; k < Math.max(x.events.length, y.events.length); k++)
      if (x.events[k] !== y.events[k]) {
        changed.push({
          target: x.target,
          common: k,
          local: x.events[k] ?? null,
          whole: y.events[k] ?? null,
          start: Math.min(x.events[k] ?? Infinity, y.events[k] ?? Infinity),
        })
        break
      }
  }
  changed.sort((u, v) => u.start - v.start || u.target[0] - v.target[0])
  result.changes = changed
  console.log('earliest divergence', changed.slice(0, 6))
}
const txt = JSON.stringify(result) + '\n'
const file = d + (chain ? 'recruitment' : 'recurrent') + '.json'
if (check) assert.equal(txt, readFileSync(file, 'utf8'))
else writeFileSync(file, txt)
