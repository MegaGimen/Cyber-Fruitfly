// Fixed preparation. Do not score an injected current or platform movement
// as autonomous flight. All interventions start after 2 s, after free
// vibration is established. The reference trial has no platform.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync, renameSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { types, clip, mean } from '../motor/connect.mjs'
import table from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
const out = process.argv[process.argv.indexOf('--out') + 1]
assert.ok(process.argv.includes('--out') && out && !existsSync(out))
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const { max } = Math
const digest = () => createHash('sha256')
const indices = (role, name) => table.groups[role].flatMap((i, k) => (table.cells[i][1] === name ? [k] : []))
const numbers = (role, name) => indices(role, name).map((j) => table.cells[table.groups[role][j]][0])
const prior = indices('vpre', 'IN12B002')
const vpreIds = numbers('vpre', 'IN12B002')
const preSlots = indices('wingsIN', 'IN11B013')
const preIds = numbers('wingsIN', 'IN11B013')
const flight = types.ifm.flatMap((v, k) => (v.startsWith('DLMn') ? [k] : []))
const avg = (v, slots) => slots.reduce((s, j) => s + v[j], 0) / slots.length
assert.equal(prior.length, 4)
assert.equal(preIds.length, 10)
assert.equal(flight.length, 10)
const arms = {},
  checks = {},
  response = {}
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  complete: false,
  scope:
    'Tethered preparation using the same 100 ms initiation stimulus and unforced post-stimulus loop as the wing physiology assay. Load on specified legs at 2000 ms. Wing amplitude is a proxy, not an assay of folding.',
  vpreIds,
  preIds,
  pairs: Object.values(table.edges).reduce((s, v) => s + v.length / 3, 0),
  contacts: Object.values(table.edges).reduce(
    (s, v) => s + v.reduce((n, w, i) => n + (i % 3 === 2 ? w : 0), 0),
    0,
  ),
  arms,
  checks,
  response,
}
assert.ok(!report.gitDirty)
function save() {
  writeFileSync(out + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.part', out)
}
function trial(key, mask, cut = {}, command = 1) {
  const w = new CandidateRoom(prepare('openFed')),
    a = w.flies[0],
    f = a.brain.wings,
    t = a.thirstCandidate,
    launch = a.brain.environment.flight,
    q = t.wingPower,
    m = t.circuit.maintenance
  w.step()
  let k = 0
  launch.afferents = () => launch.drive.fill(k >= 20 && k < 30 ? command : 0)
  const before = digest(),
    neural = digest(),
    body = digest()
  const firstStep = q.integrations
  const peak = {},
    time = {},
    means = {},
    sample = []
  let lastLarge = null,
    ever = false,
    spikes = 0,
    quiet = null,
    returned = false
  for (; k < 350; k++) {
    const ms = (k + 1) * 10
    const after = k >= 200
    const current = after ? cut : {}
    const s = a.stimulus,
      p = a.body
    for (let j = 0; j < 6; j++) s.pads[j] = +(k < 20 || (after && (mask >> j) & 1))
    s.foot = mean(s.pads)
    s.stroke = clip(p.stroke)
    s.wingL = p.left
    s.wingR = p.right
    f.afferents(s, a.brain.legs, current)
    f.recruit(a.brain, s, current)
    f.thoracic(current)
    a.thorax.activate(a, a.drive, 0.01, current)
    assert.equal(q.integrations, q.feedback.steps)
    assert.equal(q.efferentSteps, q.integrations)
    let count = 0
    for (const word of f.power.spikes) for (const i of flight) count += (word >> i) & 1
    const values = {
      moon: max(...f.moon),
      bristle: max(...q.contact),
      wing: mean(q.wingCS),
      IN12B002: avg(m.vpre, prior),
      IN11B013: avg(f.wingsIN, preSlots),
      upper: mean(launch.upper),
      inhibit: mean(launch.inhibit),
      relay: max(...q.relay),
      local: max(...q.feedback.cells),
      tect: mean(f.tect),
      restrict: mean(f.restrict),
      meanDLMInput: avg(f.ifm, flight),
      DLMpulses: count,
      stroke: p.stroke,
      force: a.thorax.force,
      frequency: p.frequency,
    }
    if (k === 0) report.columns = ['ms', 'support', ...Object.keys(values)]
    if (k >= 100 && k < 200) spikes += count
    for (const [label, value] of Object.entries(values)) {
      assert.ok(Number.isFinite(value))
      if (value > (peak[label] ?? -Infinity)) {
        peak[label] = value
        time[label] = ms
      }
    }
    if (k >= 150) {
      const bucket = k < 200 ? 'before' : k < 210 ? 'onset' : k < 271 ? 'through710' : 'late'
      const stats = (means[bucket] ??= { n: 0 })
      stats.n++
      for (const [name, v] of Object.entries(values)) stats[name] = (stats[name] ?? 0) + v
    }
    if (p.stroke > 0.2) {
      lastLarge = ms
      ever = true
      if (quiet !== null) returned = true
    }
    if (after && p.stroke < 0.01 && quiet === null) quiet = ms
    const row = [ms, s.foot, ...Object.values(values)]
    if (!after) before.update(JSON.stringify(row))
    neural.update(
      JSON.stringify([...m.vpre, ...q.feedback.cells, ...q.relay, ...f.wingsIN, ...f.ifm, ...f.power.spikes]),
    )
    body.update(JSON.stringify([p.stroke, p.frequency, p.left, p.right, a.thorax.force, a.thorax.moment]))
    if ((k >= 195 && k < 225) || ms % 100 === 0) sample.push(row)
  }
  for (const z of Object.values(means)) for (const k of Object.keys(z)) if (k !== 'n') z[k] /= z.n
  const stopped = means.before.stroke > 0.2 && quiet !== null && quiet <= 2710 && !returned && lastLarge <= 2710
  const data = {
    mask,
    cut,
    command,
    peak,
    time,
    sample,
    means,
    integrations: q.integrations - firstStep,
    meanDLMHz: spikes / flight.length,
    ever,
    lastLarge,
    quiet,
    returned,
    stopped,
    prefix: before.digest('hex'),
    body: body.digest('hex'),
    neural: neural.digest('hex'),
  }
  arms[key] = data
  console.log(key, data.lastLarge, data.quiet, data.meanDLMHz, means.onset.moon, means.late.stroke)
  save()
}
for (const [name, args] of Object.entries({
  held: [63],
  free: [0],
  single: [1],
  still: [63, {}, 0],
  noMoon: [63, { moon: true }],
  noConnections: [63, { landingConnections: true }],
  noNew: [63, { landingHidden: true }],
  IN12: [63, { IN12B002: true }],
  by12: [63, { bodyIds: vpreIds }],
  IN11: [63, { IN11B013: true }],
  by11: [63, { bodyIds: preIds }],
  noWing: [63, { wingCS: true }],
  noUpper: [63, { AN19B001: true }],
  noTect: [63, { tect: true }],
  powerOff: [63, { ifm: true }],
  restore: [63],
}))
  trial(name, ...args)
const q = arms.held
const same = (a, b) => a.body === b.body && a.neural === b.neural
checks.sameHistory = Object.values(arms)
  .filter((x) => x.command)
  .every((a) => a.prefix === q.prefix)
checks.oneIntegration = Object.values(arms).every((a) => a.integrations === 350)
checks.release = q.means.before.stroke > 0.2 && !arms.still.ever && arms.free.means.late.stroke > 0.2
checks.restore = same(q, arms.restore)
checks.shared12 = same(arms.IN12, arms.by12) && arms.by12.means.late.IN12B002 === 0
checks.shared11 = same(arms.IN11, arms.by11) && arms.by11.means.late.IN11B013 === 0
checks.tactile = q.means.onset.moon > arms.free.means.onset.moon && arms.noMoon.means.late.moon === 0
checks.feedback = q.neural !== arms.noConnections.neural && q.body !== arms.noConnections.body
checks.shutdown = arms.powerOff.stopped && arms.noWing.stopped
response.sustainedCessationWithin710ms = q.stopped
response.dependenceOnMoon = q.stopped && !arms.noMoon.stopped
response.enhancedContact = q.means.late.stroke < arms.single.means.late.stroke
response.foldingMeasured = null
report.complete = true
report.mechanism = Object.values(checks).every(Boolean)
report.allPassed = report.mechanism && Object.values(response).every(Boolean)
assert.ok(clean() && report.gitHead === git('rev-parse', 'HEAD'))
save()
console.log(checks, response)
if (!report.allPassed) process.exitCode = 1
