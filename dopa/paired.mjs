// Only the gustatory afferents receive current. The same stimuli are used
// in the larger and smaller graphs. Preserve negative and discordant rows.
import { LabellarBath } from './terminal.mjs'
import { type, indices, sugar } from '../sap/domain.mjs'
import { SensoryPort, validate } from '../sap/whole.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import hz from '../dew/hz.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
const full = process.argv.includes('--full')
const pilot = process.argv.includes('--pilot')
const check = process.argv.includes('--check')
const out = new URL('../results/unified/dopa/' + (full ? 'large' : 'small') + '.json', import.meta.url)
  .pathname
const work = process.env.CYBER_TH_PULSES ?? out + '.partial'
const all = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(work))
    : []
const save = (file) => {
  writeFileSync(file + '.tmp', JSON.stringify(all) + '\n')
  renameSync(file + '.tmp', file)
}
let g
if (full) {
  await import('../unified/native_node.mjs')
  const { preparedGraph } = await import('../unified/rivals.mjs')
  g = preparedGraph()
  validate(g)
}
const arms = ['before', 'saline', 'dopamine', 'DopEcR-RNAi', 'againstSaline', 'againstBlank', 'again', 'wash']
const labels = [
  'LgAG2',
  'LgLG4',
  'LB3a',
  'LB3b',
  'LB3c',
  'GNG353',
  'GNG468',
  'GNG588',
  'GNG143',
  'GNG108',
  'MN9',
  'MN6',
  'MN7',
  'MN4a',
  'MN4b',
]
const cells = labels.map((k) => type(k))
const protocols = [
  ['blank', 0],
  ['bilateral', 25],
  ['bilateral', 100],
  ['bilateral', 400],
  ['tarsus', 0],
  ['water', 0],
  ['left', 100],
]
const hash = () => createHash('sha256')
function test(spec) {
  const { arm, dose, site, mode, phase } = spec
  const subject = new LabellarBath({
    dose,
    arm,
    mode,
    phase,
    map: 0,
    waterHz: hz.Cameron.wild,
    load: true,
    dep: true,
  })
  const n = full ? new SensoryPort(subject, g, { load: true, dep: true }).cns : subject.brain
  const spans = cells.map((list) => list.map((i) => (full ? indices[i] : i)))
  const count = Object.fromEntries(labels.map((k) => [k, 0])),
    peak = { ...count },
    post = { ...count },
    first = {}
  const ask = hash(),
    spike = hash()
  let fired = 0,
    tail = 0
  const feet = new Float64Array(10)
  for (let i = -100; i < 1400; i += 10) {
    const on = i >= 0 && i < 1000
    const mm = on ? dose : 0
    const left = mm,
      right = site === 'left' ? 0 : mm
    const water = +(on && site === 'water')
    feet.fill(on && site === 'tarsus' ? 100 : 0)
    subject.sample(feet, [left, right], 0.5, {}, [water, water])
    assert.equal(n.clock, (i + 110) * 10)
    if (!on) assert.ok(subject.rank.every((x) => x === 0))
    if (i < 0 || site === 'blank') assert.equal(subject.total, 0)
    ask.update(subject.rank)
    spike.update(subject.spikes)
    if (full) spike.update(n.raster())
    fired += subject.total
    if (i >= 1300) tail += subject.total
    for (let j = 0; j < labels.length; j++) {
      const k = labels[j],
        v = subject.counts[k]
      assert.ok(Number.isInteger(v))
      if (v) first[k] ??= i + 10
      count[k] += v
      if (i >= 1000) post[k] += v
      for (const id of spans[j]) peak[k] = Math.max(peak[k], membrane(n, id) + 52)
    }
  }
  for (const j of sugar) assert.equal(n.graph.sign[full ? indices[j] : j], subject.original[j])
  for (const k of labels) peak[k] = +peak[k].toFixed(6)
  return {
    gain: subject.gain,
    asked: ask.digest('hex'),
    raster: spike.digest('hex'),
    fired,
    tail,
    count,
    peak,
    post,
    first,
  }
}
const variants = full
  ? [['current', 0]]
  : [['current', 0], ...[0.0625, 0.3125, 0.5625, 0.8125].map((q) => ['events', q])]
let cursor = 0
for (const [mode, phase] of variants)
  for (const [site, dose] of protocols) {
    if (pilot && !((site === 'bilateral' && dose === 100) || site === 'water')) continue
    if (pilot && mode === 'events' && phase !== 0.3125) continue
    const result = {}
    for (const arm of arms) {
      const spec = { full, site, dose, mode, phase, arm }
      let row = all[cursor]
      if (check || !row) {
        const evidence = test(spec)
        if (check) assert.deepEqual(evidence, row.evidence)
        else {
          row = { spec, evidence }
          all.push(row)
          if (!pilot) save(work)
        }
      }
      assert.deepEqual(row.spec, spec)
      const e = (result[arm] = row.evidence)
      assert.equal(e.asked, result.before.asked)
      if (arm === 'wash') assert.deepEqual(e, result.before)
      if (arm === 'again') assert.deepEqual(e, result.dopamine)
      if (site === 'blank') assert.equal(e.fired, 0)
      if (
        ['water', 'tarsus'].includes(site) &&
        !(e.count.LB3b + e.count.LB3c + result.before.count.LB3b + result.before.count.LB3c)
      )
        assert.equal(e.raster, result.before.raster)
      console.log(
        cursor++,
        site,
        dose,
        arm,
        e.fired,
        e.tail,
        e.count.LB3b + e.count.LB3c,
        e.count.GNG588,
        e.count.GNG108,
        e.count.MN9,
        e.count.MN7,
        e.peak.MN9,
      )
      if (full) globalThis.gc?.()
    }
  }
assert.equal(cursor, all.length)
if (!pilot) {
  assert.equal(cursor, full ? 56 : 280)
  if (!check) save(out)
}
