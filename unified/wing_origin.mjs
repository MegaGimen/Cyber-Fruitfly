// Reconstruct voltage at each spike from the delivery log and the exact
// subthreshold impulse response of the existing two-exponential model.
import { graph } from './native_node.mjs'
import { capture } from './input_recording.mjs'
import { setup } from './scenes.mjs'
import { groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import old from '../results/unified/native/wing_trace.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const dir = new URL('../results/unified/identity/', import.meta.url)
const file = new URL('origin.json', dir)
const { ids, ptr, links, sign, sensory } = graph
const index = new Map()
ids.forEach((id, i) => index.set(id, i))
const motor = [...groups.left, ...groups.right]
const posts = {
  wing: motor,
  ...Object.fromEntries(['DNp31', 'dPR1'].map((k) => [k, old.cutIds[k].map((id) => index.get(id))])),
}
const tags = new Map(Object.entries(posts).flatMap(([k, g]) => g.map((i) => [i, k])))
const annotations = JSON.parse(await readFile(new URL('afferent_types.json', dir)))
const types = Array.from(ids, (id) => annotations[id])
function trial(sample, load = Infinity, cut = null) {
  const n = new NerveCord(graph, 0.275, load, 0.15)
  const spikes = new Map()
  const firing = []
  n.v.set(sample.initial)
  const saved = []
  if (cut)
    for (const i of cut.from) {
      for (let j = ptr[i]; j < ptr[i + 1]; j++)
        if (cut.to.includes(links[j] & 262143)) {
          saved.push([j, links[j]])
          links[j] &= 262143
        }
    }
  let all = 0,
    mn = 0
  try {
    for (const frame of sample.frames) {
      for (const [i, x] of frame) n.inject(i, x)
      for (let j = 0; j < 100; j++) {
        n.advance(1)
        all += n.fired
        mn += n.efferent
        for (let k = 0; k < n.nEmitted; k++) {
          const i = n.emitted[k]
          if (!spikes.has(i)) spikes.set(i, [])
          spikes.get(i).push(n.clock - 1)
          if (tags.get(i) === 'wing') firing.push([n.clock - 1, ids[i]])
        }
      }
    }
  } finally {
    for (const [j, v] of saved) links[j] = v
  }
  return {
    spikes,
    summary: {
      all,
      mn,
      edges: saved.length,
      firing,
      ...Object.fromEntries(
        Object.entries(posts).map(([k, p]) => [k, p.reduce((s, i) => s + (spikes.get(i)?.length || 0), 0)]),
      ),
    },
  }
}
function reconstruct(spikes) {
  const drives = {},
    attrib = new Map()
  for (const k in posts) drives[k] = new Map()
  for (const [i, times] of spikes) if (!sensory[i]) attrib.set(i, new Float64Array(times.length))
  const nstep = 3000
  const kernel = Float64Array.from({ length: nstep }, (_, d) => (Math.exp(-d / 200) - Math.exp(-d / 50)) / 3)
  for (const [i, times] of spikes) {
    if (sign[i] === 0) continue
    const releases = []
    let last = 0,
      used = 0
    for (const spike of times) {
      const arrival = spike + 18
      if (arrival >= nstep) break
      const residual = 1 - used * Math.exp(-(arrival - last) / 1400)
      used = Math.fround(1 - 0.85 * residual)
      last = arrival
      releases.push([arrival, 0.275 * sign[i] * residual])
    }
    for (let j = ptr[i]; j < ptr[i + 1]; j++) {
      const v = links[j] & 262143
      const membrane = attrib.get(v)
      if (!membrane) continue
      const postspikes = spikes.get(v)
      let k = 0,
        charge = 0
      const count = links[j] >>> 18
      for (const [arrival, mag] of releases) {
        while (k < postspikes.length && postspikes[k] <= arrival) k++
        if (k === postspikes.length) break
        // Delivery on the same tick as a spike is cleared by reset.
        if (k && arrival - postspikes[k - 1] < 22) continue
        const value = mag * count * kernel[postspikes[k] - arrival]
        membrane[k] += value
        charge += value
      }
      if (charge !== 0 && tags.has(v)) {
        const ledger = drives[tags.get(v)]
        ledger.set(i, (ledger.get(i) || 0) + charge)
      }
    }
  }
  let low = Infinity,
    total = 0
  const events = []
  for (const [i, volts] of attrib) {
    for (const [j, v] of volts.entries()) {
      total++
      low = Math.min(low, v)
      if (tags.has(i)) events.push({ id: ids[i], time: spikes.get(i)[j], mv: +(v - 52).toFixed(6) })
    }
  }
  assert.ok(low > 6.999, 'non-sensory spike below threshold ' + low)
  const inputs = {}
  for (const k in drives)
    inputs[k] = [...drives[k]]
      .sort((a, b) => b[1] - a[1])
      .map(([i, mv]) => [ids[i], types[i], +mv.toFixed(6)])
  return { total, low, events, inputs }
}
const result = { cases: [] }
let chosen
for (const { seed, dist, yaw, results } of old.cases) {
  const cfg = setup('rivals')
  cfg.seed = seed
  cfg.flies.forEach((a, i) => {
    a.x = ((i ? 1 : -1) * dist) / 2
    a.yaw += yaw
  })
  const sample = capture(cfg, 30, { legacy: true })
  const baseline = trial(sample, 2000)
  const reference = trial(sample)
  for (const [r, caseName] of [
    [baseline, 'default'],
    [reference, 'base'],
  ])
    assert.deepEqual(r.summary.firing, results[caseName].firing)
  const voltages = reconstruct(reference.spikes)
  console.log('case', seed, voltages.total, voltages.low)
  if (!chosen) {
    chosen = {}
    for (const [name, pre] of Object.entries(voltages.inputs)) {
      console.log(name, pre.slice(0, 6))
      chosen[name] = pre.slice(0, 4).map(([id]) => index.get(id))
    }
    result.sourceIds = Object.fromEntries(Object.entries(chosen).map(([k, v]) => [k, v.map((i) => ids[i])]))
  }
  const cuts = {}
  for (const k in chosen) cuts[k] = trial(sample, Infinity, { from: chosen[k], to: posts[k] }).summary
  const repeat = trial(sample)
  assert.deepEqual(repeat.summary, reference.summary)
  console.log(
    'wing',
    reference.summary.wing,
    Object.entries(cuts).map(([k, s]) => [k, s[k], s.wing]),
  )
  result.cases.push({ seed, normal: baseline.summary, relaxed: reference.summary, voltages, cuts })
}
if (process.argv.includes('--check')) assert.deepEqual(result, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(result) + '\n')
