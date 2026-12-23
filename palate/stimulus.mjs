// Timed perturbations of the nominated sensory cells. Clocks use 0.1 ms.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { receptorCurrent } from '../unified/antenna.mjs'

export function train(cells, seed, duration, kind) {
  const width = kind.endsWith('Current') ? 10 : 1
  const rand = kind.startsWith('random')
  assert.ok(duration % width === 0)
  const stim = []
  for (const { i, hz } of cells) {
    assert.ok(hz > 0 && hz * width < 10000)
    const p = (hz * width) / 10000
    let key = createHash('sha256')
      .update('cns-sugar-train-v1/' + seed + '/' + i)
      .digest()
      .readUInt32BE(0)
    const u = () => {
      key = (Math.imul(1664525, key) + 1013904223) >>> 0
      return (key + 0.5) / 4294967296
    }
    if (rand) {
      const stride = () => 1 + Math.floor(Math.log(u()) / Math.log1p(-p))
      for (let k = stride() - 1; k * width < duration; k += stride()) stim.push([k * width, i])
    } else {
      let phase =
        createHash('sha256')
          .update('MCNS-T1-v1/' + seed + '/phase' + i)
          .digest()
          .readUInt32BE(0) / 4294967296
      for (let t = 0; t < duration; t += width) {
        phase += p
        if (phase >= 1) {
          phase--
          stim.push([t, i])
        }
      }
    }
  }
  stim.sort(([t, a], [q, b]) => t - q || a - b)
  return stim
}
export function excite(graph, params) {
  const { source, seed, groups, kind, duration, tail = 0, load, dep, save = false } = params
  const current = kind.endsWith('Current')
  const input = params.train ?? train(source, seed, duration, kind)
  const n = new NerveCord(graph, 0.275, load ? 2000 : Infinity, dep ? 0.15 : 0)
  if (params.precise) {
    n.g = new Float64Array(graph.n)
    n.v = new Float64Array(graph.n)
  }
  const selected = new Uint8Array(graph.n)
  const stats = {}
  const tag = Array(graph.n)
  const emitted = []
  for (const { i } of source) {
    assert.ok(graph.sensory[i] && !graph.motor[i] && !selected[i])
    selected[i] = 1
    // A separate control eliminates input to *stimulated* receptors
    // only. Never use this switch in an intact chamber.
    if (params.blockReturn) n.efficacy[i] = 0
  }
  if (params.train) {
    let previous = -1
    for (const [t, i] of input) {
      assert.ok(
        selected[i] &&
          Number.isInteger(t) &&
          t >= 0 &&
          t >= previous &&
          t < duration &&
          (!current || t % 10 === 0),
      )
      previous = t
    }
  }
  for (const [k, ids] of Object.entries(groups)) {
    stats[k] = { events: 0, first: null, post: 0, final: 0, max: 0 }
    for (const i of ids) {
      assert.equal(tag[i], undefined)
      tag[i] = k
    }
  }
  const h = createHash('sha256')
  let car = 0,
    total = 0,
    post = 0,
    visits = 0,
    late = 0
  const width = current ? 10 : 1
  const mask = new Set()
  for (let t = 0; t < duration + tail; t += width) {
    if (current) {
      for (const i of mask) n.inject(i, 0)
      mask.clear()
      while (input[car]?.[0] === t) {
        const i = input[car++][1]
        n.inject(i, receptorCurrent(0.001))
        mask.add(i)
      }
    }
    n.advance(width)
    params.afterStep?.(n, width)
    total += n.fired
    visits += n.visited
    if (t >= duration) post += n.fired
    if (t >= duration + tail - 1000) late += n.fired
    for (let j = 0; j < n.nEmitted; j++) {
      const i = n.emitted[j],
        events = n.spikes[i]
      if (!current && selected[i]) n.refractory[i] = 0
      if (save === true || save?.[i]) emitted.push([t, i, events])
      const q = stats[tag[i]]
      if (q) {
        q.events += events
        q.first ??= t
        q.post += events * +(t >= duration)
        q.final += events * +(t >= duration + tail - 1000)
      }
      h.update(t + ',' + i + ',' + events + '\n')
    }
    if (!current) {
      // Brian2's default slot order is state integration, threshold,
      // synaptic actions (including PoissonInput to v), then resets.
      while (input[car]?.[0] === t) {
        const i = input[car++][1]
        if (n.spikes[i]) continue
        n.settle(i, n.clock - 1)
        assert.equal(n.refractory[i], 0)
        n.v[i] += 0.275 * 250
        n.activate(i)
      }
    }
    if ((t + width) % 10 === 0)
      for (const [k, ids] of Object.entries(groups)) {
        const s = stats[k]
        for (const i of ids) if (!selected[i]) s.max = Math.max(s.max, membrane(n, i) + 52)
      }
  }
  assert.equal(car, input.length)
  for (const q of Object.values(stats)) q.max = +q.max.toFixed(6) + 0
  if (!input.length) assert.equal(total, 0)
  return {
    stimuli: input.length,
    hash: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
    total,
    post,
    late,
    visits,
    stats,
    digest: h.digest('hex'),
    ...(save ? { emitted, input } : {}),
  }
}
