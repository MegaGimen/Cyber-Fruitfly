// Offline only. Rank signed synapse-count-weighted release arriving before
// the end of the window. This proxy does not correct for postsynaptic refractoriness.
import { capture } from './input_recording.mjs'
import { graph } from './native_node.mjs'
import { groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { setup } from './scenes.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const file = new URL('../results/unified/native/wing_trace.json', import.meta.url)
const { ptr, links, ids, sign } = graph,
  mask = (1 << 18) - 1
const motors = [...groups.left, ...groups.right]
const targets = new Set(motors)
function trial({ frames, initial }, cut = [], load = Infinity) {
  const n = new NerveCord(graph, 0.275, load, 0.15)
  n.v.set(initial)
  const firing = [],
    score = new Map(),
    saved = []
  let all = 0,
    motor = 0
  try {
    for (const i of cut)
      for (let j = ptr[i]; j < ptr[i + 1]; j++)
        if (targets.has(links[j] & mask)) {
          saved.push([j, links[j]])
          links[j] &= mask
        }
    for (const frame of frames) {
      for (const [i, x] of frame) n.inject(i, x)
      for (let t = 0; t < 100; t++) {
        n.advance(1)
        all += n.fired
        motor += n.efferent
        for (let k = 0; k < n.nEmitted; k++) {
          const i = n.emitted[k]
          if (targets.has(i)) firing.push([n.clock - 1, ids[i]])
        }
        const count = n.pending[n.clock % 19]
        let head = n.head
        for (let k = 0; k < count && n.clock < frames.length * 100; k++) {
          const i = n.queue[head++]
          if (head === n.queue.length) head = 0
          const residual = 1 - n.used[i] * Math.exp(-(n.clock - n.emission[i]) / 1400)
          for (let j = ptr[i]; j < ptr[i + 1]; j++) {
            const post = links[j] & mask
            if (targets.has(post)) score.set(i, (score.get(i) ?? 0) + residual * sign[i] * (links[j] >>> 18))
          }
        }
      }
    }
  } finally {
    for (const [j, x] of saved) links[j] = x
  }
  return { all, motor, firing, edges: saved.length, rank: [...score].sort((a, b) => b[1] - a[1]) }
}
const source = capture(undefined, 30, { legacy: true })
const base = trial(source)
console.log(
  base.all,
  base.motor,
  base.firing.length,
  base.rank.slice(0, 15).map(([i, w]) => [i, ids[i], Math.round(w)]),
  base.firing.slice(0, 6),
)
const archived = JSON.parse(await readFile(new URL('transmission.json', file))).rows.find(
  (x) => x.input === 'room' && !x.load && x.depression && !x.cut.length,
)
assert.deepEqual([base.all, base.motor, base.firing.length], [archived.all, archived.motor, archived.wing])
const top = base.rank.slice(0, 4).map(([i]) => i)
const cuts = {
  DNp31: [top[0], top[2]],
  dPR1: [top[1], top[3]],
  both: top,
  nextFour: base.rank.slice(4, 8).map(([i]) => i),
}
assert.deepEqual(
  cuts.DNp31.map((i) => ids[i]),
  [10264, 10249],
)
assert.deepEqual(
  cuts.dPR1.map((i) => ids[i]),
  [800323, 800329],
)
const report = {
  cutIds: Object.fromEntries(Object.entries(cuts).map(([k, v]) => [k, v.map((i) => ids[i])])),
  release: base.rank.slice(0, 15).map(([i, x]) => [ids[i], +x.toFixed(3)]),
  cases: [],
}
for (const [seed, dist, yaw] of [
  [4119, 4, 0],
  [526979, 3.6, -0.19],
  [649193, 5.5, 0.14],
]) {
  const cfg = setup('rivals')
  cfg.seed = seed
  for (const [i, f] of cfg.flies.entries()) {
    f.x = ((i ? 1 : -1) * dist) / 2
    f.yaw += yaw
  }
  const sample = seed === 4119 ? source : capture(cfg, 30, { legacy: true })
  const results = {}
  const arms = { default: [], base: [], ...cuts, restore: [] }
  for (const [arm, indices] of Object.entries(arms)) {
    const { all, motor, firing, edges } =
      arm === 'base' && seed === 4119 ? base : trial(sample, indices, arm === 'default' ? 2000 : Infinity)
    results[arm] = { all, motor, edges, firing }
    console.log(seed, arm, all, motor, edges, firing.length)
  }
  assert.deepEqual(results.restore, results.base)
  report.cases.push({ seed, dist, yaw, results })
}
if (process.argv.includes('--check')) assert.deepEqual(report, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(report) + '\n')
