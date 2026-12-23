// Register a real drop and let every sample come from the moving body.
// The isolated preparation activates only gustatory afferents. The shared
// preparation steps the same MaleCNS with the chamber's concurrent inputs.
import { assay } from './assay.mjs'
import { bind, validate } from '../sap/whole.mjs'
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { indices } from '../sap/domain.mjs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const g = withCompartments(graph)
const info = validate(g)
console.log(info)
const dir = new URL('../results/unified/meniscus/', import.meta.url).pathname
const shared = process.argv.includes('--shared'),
  pilot = process.argv.includes('--pilot')
const dst = dir + (shared ? 'common' : 'whole') + '.json'
const tmp = process.env.CYBER_INTACT_MOUTH ?? dst + '.partial'
const check = process.argv.includes('--check')
const saved = check
  ? JSON.parse(readFileSync(dst))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(p + '.tmp', p)
}
const rows = JSON.parse(readFileSync(dir + 'half.json'))
const params = { seed: 4119, kind: 'sugar', distance: 3, offset: 0, yaw: 0, volume: 0.5 }
const damp = { load: true, dep: true }
const hard = [
  ['lip', { cuts: [['LB3b'], ['LB3c']] }],
  ['quiet9', { silence: ['MN9'] }],
  ['quiet4', { silence: ['MN4a', 'MN4b'] }],
]
const arms = shared
  ? [
      ['shared', damp],
      ...hard.map(([k, v]) => [k, { ...damp, ...v }]),
      ['blind', { ...damp, blind: true }],
      ['restore', damp],
    ]
  : [
      ['core', { slice: true }],
      ['anatomy', {}],
      ['loaded', damp],
      ['depletion', { dep: true }],
      ['fanIn', { load: true }],
      ['localLoaded', { slice: true, ...damp }],
      ...hard,
      ['noModulation', { state: 'off' }],
      ['GNG232', { cuts: [['GNG232']] }],
      ['GNG241', { cuts: [['GNG241']] }],
      ['Fdg', { cuts: [['GNG588']] }],
      ['Roundup', { cuts: [['GNG108', 'MN9']] }],
      ['foot', { cuts: [['LgAG2'], ['LgLG4']] }],
      ['events', { mode: 'events' }],
      ['restore', {}],
      ['loadedRestore', damp],
    ]
const hash = () => createHash('sha256')
const inside = new Uint8Array(g.n)
for (const i of indices) inside[i] = 1
function measure(arm, opt) {
  const steps = pilot ? 80 : shared ? 130 : 450
  const { slice, blind, ...settings } = opt
  let core, port
  const setup = (w) => {
    const a = w.flies[0]
    if (blind) w.cut.blind = w.dark.blind = true
    if (!slice) port = bind(a, g, { ...settings, shared })
    core = port?.cns ?? a.palate.primary.brain
    if (shared) assert.equal(core, a.rival.core)
  }
  const sense = hash(),
    brain = hash(),
    motor = hash(),
    control = hash()
  let spikes = 0,
    outside = 0,
    during = 0,
    tail = 0,
    last = 0,
    peak = 0,
    first = null,
    lastTaste = null,
    after = 0,
    current = null
  const times = []
  const observer = (w) => {
    const ms = w.ms,
      a = w.flies[0],
      p = a.palate.primary
    assert.equal(core.clock, ms * 10)
    assert.equal(p.steps * 10, ms)
    if (shared) assert.equal(a.rival.steps, p.steps)
    let input = 0
    for (const v of p.rank) input += v
    if (input > 0) {
      lastTaste = ms
      after = 0
    }
    if (lastTaste !== null && first === null) {
      first = ms
      current = { rank: Array.from(p.rank), h: a.h.insulin, at: ms }
    }
    sense.update(JSON.stringify([ms, ...p.rank, ...p.weights]))
    const hits = p.total
    const own = p.spikes.reduce((s, v) => s + v, 0)
    assert.ok(own <= hits)
    spikes += hits
    outside += hits - own
    if (input > 0) during += hits
    if (ms > 10 * steps - 100) tail += hits
    if (hits) last = ms
    peak = Math.max(peak, hits)
    if (lastTaste !== null && input === 0) after += hits
    brain.update(Buffer.from(p.spikes))
    motor.update(JSON.stringify([...p.muscle]))
    const cells = []
    if (settings.mode !== 'events') {
      assert.equal(hits, core.fired)
      let visible = 0
      for (let j = 0; j < core.nEmitted; j++) {
        const i = core.emitted[j],
          q = core.spikes[i]
        if (slice || inside[i]) visible += q
        cells.push(i + q * 262144)
      }
      assert.equal(visible, own)
      control.update(Buffer.from(Uint32Array.from(cells).buffer))
    }
    if (ms % 100 === 0 || (ms >= 270 && ms <= 530))
      times.push([
        ms,
        input,
        hits,
        own,
        core.distinct,
        p.counts.MN9,
        p.counts.MN4a + p.counts.MN4b,
        p.counts.MN7,
        a.stats.foodNL,
      ])
    if (pilot && ms % 100 === 0) console.log('progress', arm, ...times.at(-1))
  }
  const q = assay(params, { setup, observer, steps, settings })
  if (!pilot && arm === 'core')
    assert.deepEqual(q, rows.find((x) => x.kind === 'sugar' && x.arm === 'intact').q)
  assert.equal(spikes, q.n.pulse)
  if (opt.silence) for (const k of opt.silence) assert.equal(q.n[k], 0)
  return {
    q,
    first,
    current,
    lastTaste,
    spikes,
    outside,
    during,
    peak,
    distinct: core.distinct,
    last,
    tail,
    after,
    stimulus: sense.digest('hex'),
    muscle: motor.digest('hex'),
    local: brain.digest('hex'),
    emitted: settings.mode === 'events' ? null : control.digest('hex'),
    times,
  }
}
let reference, scaled, initial
let i = 0
for (const [arm, opt] of arms) {
  if (pilot && !(shared ? ['shared'] : ['core', 'loaded', 'anatomy']).includes(arm)) continue
  let row = saved[i]
  if (
    !row ||
    (check && (process.argv.includes('--all') || ['core', 'shared', 'anatomy', 'loaded'].includes(arm)))
  ) {
    assert.ok(!check || row)
    const t = measure(arm, opt)
    if (row) assert.deepEqual(t, row.t)
    else {
      row = { arm, opt, t }
      saved.push(row)
      if (!pilot) save(tmp)
    }
  }
  assert.deepEqual([row.arm, row.opt], [arm, opt])
  const { t } = row,
    q = t.q
  if (!shared) {
    initial ??= t.current
    assert.deepEqual(t.current, initial)
  }
  if (arm === 'anatomy' || arm === 'shared') reference = t
  if (arm === 'loaded') scaled = t
  if (arm === 'restore') assert.deepEqual(t, reference)
  if (arm === 'loadedRestore') assert.deepEqual(t, scaled)
  console.log(
    'complete',
    i++,
    arm,
    t.distinct,
    t.spikes,
    t.outside,
    t.peak,
    t.tail,
    t.last,
    q.first.contact,
    q.first.MN9,
    q.n.MN9,
    q.n.MN4a + q.n.MN4b,
    q.n.MN7,
    q.first.draw,
    q.first.swallow,
    q.intake,
    q.surfaces.frames.any ?? 0,
  )
  globalThis.gc?.()
}
assert.equal(i, saved.length)
if (!check && !pilot) save(dst)
