// Separate the effects of cutting a projection, its parent neuron and
// individual anatomical branches. Only receptor cells receive external events.
import { g, read, db, groups, cut, measure, byTime, incoming, names } from './voltage.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const root = new URL('../results/unified/palate/', import.meta.url).pathname
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const extra = process.argv.includes('--new')
const baseline = JSON.parse(readFileSync(root + 'threshold.json'))
const site = names.flatMap((t, i) => (t === 'GNG143' ? [i] : []))
const selected = [...groups.MN9, ...groups.GNG108, ...site]
const keep = new Uint8Array(g.n)
const dest = new Uint8Array(g.n)
for (const i of selected) keep[i] = dest[i] = 1
for (let i = 0; i < g.n; i++) {
  const a = g.arbors[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
  for (const packed of a)
    if (dest[packed & 262143]) {
      keep[i] = 1
      break
    }
}
const side = site.find((k) => g.ids[k] === 12935)
assert.equal(site.length, 2)
assert.ok(side)
const treatments = {
  intact: [],
  'Roundup>MN9': [['GNG108', 'MN9']],
  'GNG143>Roundup': [['GNG143', 'GNG108']],
  '12935>Roundup': [[side, 'GNG108']],
  '12268>Roundup': [[site.find((i) => i !== side), 'GNG108']],
  'GNG143>MN9': [['GNG143', 'MN9']],
  'both>MN9': [
    ['GNG108', 'MN9'],
    ['GNG143', 'MN9'],
  ],
  restore: [],
}
function focused(q, brain) {
  const m = byTime(q)
  const output = []
  const ticks = (i) => m.get(i) ?? []
  for (const i of selected) {
    const spikes = ticks(i)
    if (!spikes.length) continue
    const times = groups.MN9.includes(i) ? spikes : spikes.slice(0, 1)
    const paths = []
    for (const t of times) {
      const { total, reset, inputs } = incoming(i, m, t, brain)
      const prev = incoming(i, m, t - 1, brain)
      assert.ok(total >= 7 - 0.0003 && prev.total <= 7 + 0.0003, [i, t, prev.total, total])
      const pathsHere = inputs
        .slice(0, 6)
        .map((v) => [v.node[1], v.node[2], v.count, v.contribution, v.spikes.at(-1)])
      paths.push({ t, total, before: prev.total, reset, paths: pathsHere, n: inputs.length })
    }
    output.push({
      neuron: read(i),
      before: spikes.filter((t) => t < 5000).length,
      after: spikes.filter((t) => t >= 5000).length,
      paths,
    })
  }
  return output
}
const rows = []
const seeds = extra ? [41, 53, 71, 97, 131, 157, 211, 239] : [0, 1, 2, 3, 4, 5, 6, 7]
const preset = root + (extra ? 'heldout' : 'detour') + '.json'
const partial =
  (process.env.CYBER_PALATE ?? '/tmp/cyber-palate') + (extra ? '/heldout.partial' : '/detour.partial')
const sink = (file, v) => {
  writeFileSync(file + '.tmp', JSON.stringify(v) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [name, edges] of Object.entries(treatments)) {
  const { brain, signs } = cut(edges)
  const block = { name, signs, trials: [] }
  rows.push(block)
  for (const seed of seeds) {
    if (pilot && seed !== seeds[0]) break
    for (const skin of ['up', 'both']) {
      const q = measure(brain, seed, skin, keep)
      if (!extra) {
        const parent = baseline[seed][skin]
        assert.equal(q.hash, parent.hash)
        if (!edges.length) assert.equal(parent.digest, q.digest)
      }
      const motor = q.stats.MN9
      const activity = focused(q, brain)
      const trial = {
        seed,
        skin,
        digest: q.digest,
        hash: q.hash,
        n: q.total,
        post: q.post,
        late: q.late,
        start: motor.first,
        before: motor.events - motor.post,
        after: motor.post,
        activity,
      }
      if (name === 'restore') assert.deepEqual(trial, rows[0].trials[block.trials.length])
      if (name === 'Roundup>MN9' && !extra) {
        const data = JSON.parse(readFileSync(root + 'causal.json')).find((x) => x.name === name)
        assert.equal(q.digest, data.results[seed][skin].digest)
      }
      block.trials.push(trial)
      console.log(
        name,
        seed,
        skin,
        trial.before,
        trial.after,
        q.total,
        q.late,
        activity.map((w) => w.neuron[2] + '.' + w.neuron[1] + '=' + w.paths[0].paths[0][1]).join(' '),
      )
      if (!check && !pilot) sink(partial, rows)
    }
  }
}
if (!pilot) {
  if (check) assert.deepEqual(rows, JSON.parse(readFileSync(preset)))
  else sink(preset, rows)
}
