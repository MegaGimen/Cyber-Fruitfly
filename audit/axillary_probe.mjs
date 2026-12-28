// Probe the proposed contact-to-axillary branch without injecting it back
// into the body. Matched downstream lesions use the identical receptor
// streams, and disconnection cannot remove a sensory signal upstream.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { axillary, newAxillary, inhibitoryAxillary } from '../thirst_circuit/axillary.mjs'
import net from '../thirst_circuit/axillary.json' with { type: 'json' }
import { prepare } from '../integrated/room_catalog.mjs'
import { mean, clip } from '../motor/connect.mjs'
const arg = process.argv.indexOf('--out')
assert.ok(arg >= 2)
const out = process.argv[arg + 1]
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const members = (k, which = net.groups[k].map((_, i) => i)) => which.map((i) => net.cells[net.groups[k][i]][0])
const inhibitory = members('pre', inhibitoryAxillary)
const anatomy = { synapses: {}, iii1: members('iii1'), iii3: members('iii3'), inhibitory }
for (const name of ['moon>pre', 'pre>iii1', 'pre>iii3']) {
  const row = net.edges[name]
  let n = 0
  for (let i = 0; i < row.length; i += 3)
    if (inhibitoryAxillary.includes(row[i + (name === 'moon>pre' ? 0 : 1)])) n += row[i + 2]
  anatomy.synapses[name] = n
}
assert.equal(inhibitory.length, 2)
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'integrated', 'motor', 'unified'),
  scope:
    'Tethered preparation. Proposal only. Axillary activity is measured, never fed to a muscle. No claim of demonstrated wing disengagement. The 0.71 s window estimates persistent vibration after tarsal input. Active folding itself is untested.',
  anatomy,
  columns: 'endTimeMS moon meanIN06B019 iii1_L iii1_R iii3_L iii3_R stroke force',
  arms: {},
  complete: false,
}
const pulses = [
  { arm: 'contact', stimulus: 1 },
  { arm: 'free', stimulus: 1 },
  { arm: 'noActivation', stimulus: 0 },
]
for (const { arm, stimulus } of pulses) {
  const w = new CandidateRoom(prepare('openFed')),
    a = w.flies[0],
    f = a.brain.wings,
    p = a.body
  w.step()
  const s = a.stimulus,
    g = a.brain.environment.flight
  const groups = {
    intact: {},
    noMoon: { moonToAxillary: true },
    noIN: { IN06B019: true },
    noINids: { bodyIds: new Set(inhibitory) },
    noPre: { axillaryRelays: true },
    noIII1: { iii1: true },
    reattach: {},
  }
  const probes = Object.entries(groups).map(([k, cut]) => ({
    k,
    cut,
    state: newAxillary(),
    records: [],
    hash: createHash('sha256'),
  }))
  let frame = 0,
    lastStrokeMS = null
  g.afferents = () => {
    g.drive.fill(frame >= 20 && frame < 30 ? stimulus : 0)
  }
  for (; frame < 350; frame++) {
    s.foot = +(frame < 20 || (frame >= 200 && arm !== 'free'))
    s.pads.fill(s.foot)
    s.stroke = clip(p.stroke)
    s.wingL = p.left
    s.wingR = p.right
    f.afferents(s, a.brain.legs, {})
    f.recruit(a.brain, s, {})
    f.thoracic({})
    a.thorax.activate(a, a.drive, 0.01, {})
    if (p.stroke > 0.25) lastStrokeMS = (frame + 1) * 10
    for (const { state, cut, records, hash } of probes) {
      axillary(a, state, cut)
      const z = state.rate
      const values = [
        (frame + 1) * 10,
        mean(f.moon),
        mean(inhibitoryAxillary.map((j) => z.pre[j])),
        ...z.iii1,
        ...z.iii3,
        p.stroke,
        a.thorax.force,
      ]
      assert.ok(values.every(Number.isFinite))
      hash.update(JSON.stringify(values))
      records.push(values)
    }
  }
  const results = {}
  for (const { k, records, hash } of probes) {
    const window = (i, j) => records[0].map((_, column) => mean(records.slice(i, j).map((v) => v[column])))
    const metrics = { preContact: window(150, 200), onset: window(200, 210), steady: window(250, 300) }
    results[k] = {
      ...metrics,
      digest: hash.digest('hex'),
      earlyChange: mean(metrics.onset.slice(3, 5)) - mean(metrics.preContact.slice(3, 5)),
      records: records.filter((r, i) => i % 10 === 9 || (i >= 198 && i < 212)),
    }
  }
  const stops = lastStrokeMS !== null && lastStrokeMS >= 1900 && lastStrokeMS <= 2710
  report.arms[arm] = { results, lastStrokeMS, stops }
  console.log(
    arm,
    'III1 early delta',
    results.intact.earlyChange,
    'after removing Moonlander efferents',
    results.noMoon.earlyChange,
    'last vibration',
    lastStrokeMS,
  )
}
const c = report.arms.contact.results
report.checks = {
  sameInputRestore: c.intact.digest === c.reattach.digest,
  bodyAndClass: c.noIN.digest === c.noINids.digest,
  terminalSilent: c.noIII1.records.every((r) => r[3] === 0 && r[4] === 0),
  contactIncreases: c.intact.earlyChange > report.arms.free.results.intact.earlyChange,
  moonRequired: c.intact.earlyChange > 0 && c.noMoon.earlyChange <= 0,
  foreseenArrest: report.arms.contact.stops && !report.arms.free.stops,
}
report.complete = true
report.allPassed = Object.values(report.checks).every(Boolean)
writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
if (!report.allPassed) process.exitCode = 1
