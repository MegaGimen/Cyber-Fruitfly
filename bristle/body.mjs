// Closed-loop comparison. Displacement is sampled at the current lobe
// contact. The controller has no release id and no experimental endpoint.
import { graph } from '../unified/native_node.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { assay } from '../meniscus/assay.mjs'
import { JointAfferents } from '../dew/receptor.mjs'
import { bind, validate } from '../sap/whole.mjs'
import { linkLobes } from './link.mjs'
import { groups, audit, disable } from './receiver.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import hz from '../dew/hz.json' with { type: 'json' }
const full = preparedGraph()
assert.equal(full.links, graph.links)
validate(full)
console.log(audit(full))
const check = process.argv.includes('--check'),
  pilot = process.argv.includes('--pilot'),
  live = process.argv.includes('--shared')
const path = new URL('../results/unified/bristle/', import.meta.url).pathname
const outfile = path + (live ? 'common' : 'isolated') + '.json'
const tmp = process.env.CYBER_LIP_SENSOR ?? outfile + '.partial'
const saved = check
  ? JSON.parse(readFileSync(outfile))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(p + '.tmp', p)
}
const list = [
  ['sugar', 0.5],
  ['water', 0.6],
  ['sugar', 1],
  ['water', 1],
  ['water', 0.5],
  ['sugar', 0.2],
]
const interventions = [
  'intact',
  'none',
  1,
  2,
  4,
  8,
  12,
  'noSpread',
  'noFill',
  'noSense',
  'MN6',
  'MN7',
  'noTouch',
  'restore',
]
const networks = { noSpread: disable(full, 'spread'), noFill: disable(full, 'fill') }
function run(spec) {
  const { kind, volume, arm } = spec
  const settings = { receptors: JointAfferents, waterHz: hz.Cameron.wild }
  const request = { kind, volume, distance: 3, offset: 0, yaw: 0, seed: 4119 }
  const hash = createHash('sha256')
  let touch, n
  const summary = { clock: 0, total: 0, first: {}, sums: {}, peak: {}, events: [], maxInput: 0 }
  const setup = (w) => {
    const a = w.flies[0]
    const options = {
      load: live,
      dep: live,
      shared: live,
      silence: ['MN6', 'MN7'].includes(arm) ? [arm] : [],
    }
    const port = bind(a, networks[arm] ?? full, options)
    n = port.cns
    touch = linkLobes(w, a, { bend: typeof arm === 'number' ? arm : arm === 'none' ? 0 : 'surface' })
    if (arm === 'noTouch') w.cut.BM_Taste = w.dark.BM_Taste = true
    if (arm === 'noSense') {
      w.cut.taste = w.dark.taste = true
    }
  }
  const observer = (w) => {
    const [a] = w.flies,
      p = a.palate.primary,
      b = touch.dendrites
    assert.equal(n.clock, w.ms * 10)
    assert.equal(p.steps * 100, n.clock)
    if (live) assert.equal(n, a.rival.core)
    assert.equal(a.palate.waterTone, 0)
    assert.ok(!a.oral.bristle.some(Boolean))
    assert.ok(!a.brain.water.input.some(Boolean))
    let changed = false
    function note(k, v) {
      if (v && !summary.first[k]) {
        summary.first[k] = w.ms
        changed = true
      }
      summary.sums[k] = (summary.sums[k] ?? 0) + v
      summary.peak[k] = Math.max(summary.peak[k] ?? 0, v)
    }
    for (const [label, ids] of Object.entries(groups)) {
      const spikes = ids.reduce((s, i) => s + n.spikes[i], 0)
      note(label, spikes)
    }
    for (const [label, v] of Object.entries(p.counts)) note(label, v)
    note('requested', b.active)
    note('exposed', +(a.jaw.last?.index >= 0))
    note('open', +a.brain.mouth.open)
    note('L', b.output[0])
    note('R', b.output[1])
    note('wetMN7', a.jaw.last?.index >= 0 ? p.counts.MN7 : 0)
    note('spreadL', touch.state.lab[0])
    note('spreadR', touch.state.lab[1])
    if (!a.jaw.last?.hit.some((x) => x >= 0)) assert.equal(b.active, 0)
    if (b.active) assert.ok(a.jaw.last.at === w.ms - 10)
    for (const [j, site] of b.sites.entries()) if (b.hz[j]) assert.ok(a.jaw.last.hit[site.lobe] >= 0)
    const fluid = a.stats.waterNL + a.stats.foodNL
    note('gulp', +(fluid > 0))
    if (arm === 'noTouch' || arm === 'none') assert.equal(b.active, 0)
    if (arm === 'noSense') assert.ok(!p.rank.some(Boolean))
    if (arm === 'MN6' || arm === 'MN7') assert.equal(p.counts[arm], 0)
    if (arm === 'MN7') assert.ok(touch.state.lab.every((x) => x === 0))
    summary.total += n.fired
    summary.clock = n.clock
    summary.maxInput = Math.max(summary.maxInput, ...b.bend)
    if (changed || w.ms % 100 === 0)
      summary.events.push([
        w.ms,
        b.active,
        ...b.output,
        p.counts.MN9,
        p.counts.MN6,
        p.counts.MN7,
        ...touch.state.lab,
        ...touch.state.bend,
        fluid,
        n.fired,
      ])
    hash.update(Buffer.from(n.raster().buffer))
  }
  const trial = assay(request, { setup, settings, observer, steps: 80 })
  if (summary.first.requested) assert.ok(summary.first.exposed <= summary.first.requested)
  if (arm === 'MN7') assert.equal(trial.account.subjects[0].drawn, 0)
  return {
    trial,
    summary,
    digest: hash.digest('hex'),
    integral: touch.dendrites.integral,
    over: touch.dendrites.extreme,
    long: touch.dendrites.long,
  }
}
let index = 0
for (const [kind, volume] of list) {
  const base = (kind === 'sugar' && volume === 0.5) || (kind === 'water' && volume === 0.6)
  if (pilot && !base) continue
  let steady, blank
  for (const arm of pilot
    ? ['intact', 'none', 8]
    : base
      ? interventions
      : ['intact', 'none', 'noTouch', 'restore']) {
    const spec = { kind, volume, arm, live }
    let record = saved[index]
    if (
      !record ||
      (check && (process.argv.includes('--all') || (base && ['intact', 'noTouch', 'restore'].includes(arm))))
    ) {
      const q = run(spec)
      if (check) assert.deepEqual(q, record.q)
      else {
        record = { spec, q }
        saved.push(record)
        if (!pilot) save(tmp)
      }
    }
    assert.deepEqual(record.spec, spec)
    const { q } = record
    if (arm === 'intact') steady = q
    if (arm === 'restore') assert.deepEqual(q, steady)
    if (arm === 'none') blank = q
    if (arm === 'noTouch') assert.deepEqual(q, blank)
    const { trial: t, summary: m } = q
    console.log(
      index++,
      kind,
      volume,
      arm,
      t.first.contact,
      m.first.requested,
      m.sums.bristle,
      m.sums.MN9,
      m.sums.MN6,
      m.sums.MN7,
      m.sums.wetMN7,
      t.first.draw,
      t.first.swallow,
      t.intake,
      t.surfaces.frames.any ?? 0,
      q.long,
      q.over,
    )
    globalThis.gc?.()
  }
}
assert.equal(saved.length, index)
if (!check && !pilot) save(outfile)
