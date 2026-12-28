// Ensure that none of the archived high-level policies are entered by
// a free live fly, including a new adult constructed by the same room.
// Do not suppress an output to satisfy the negative controls.
import '../unified/native_node.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { setup } from '../unified/scenes.mjs'
import { Brain } from '../endocrine/brain.mjs'
import db from '../thirst_circuit/social.json' with { type: 'json' }
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const output = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'unified', 'audit'),
  scope:
    'Unrestrained orchard. P1 population cut vs the same body IDs. A second test makes entry into a previous aggregate update fail immediately.',
  arms: {},
  complete: false,
}
const { arms } = report
const save = () => {
  if (output) {
    writeFileSync(output + '.part', JSON.stringify(report, null, 2) + '\n')
    renameSync(output + '.part', output)
  }
}
const allPC = db.groups.pc.map((i) => db.cells[i][0])
const previous = Brain.prototype.update
const oldChem = Brain.prototype.chemistry
const reject = () => {
  throw Error('old aggregate controller was called')
}
const { max, abs } = Math
function run(mode, cut = {}, steps = 120) {
  const cfg = setup('orchard')
  if (mode.startsWith('alone')) cfg.flies.length = 1
  const factory = () => ({ w: new CandidateRoom(structuredClone(cfg), { cut }) })
  let { w } = factory()
  const h = createHash('sha256'),
    samples = []
  const peak = { pc: 0, mean: 0, voice: 0, wing: 0, fg: 0, pip: 0, press: 0, t1: 0, aperture: 0 }
  let mismatch = 0,
    restored = 0
  const tag = 'livecycle-' + report.gitHead
  for (let i = 0; i < steps; i++) {
    if (i === 60 && mode === 'restore') {
      const state = saveCandidate({ w }, tag)
      w = restoreCandidate(state, factory, tag).w
      restored++
    }
    w.step()
    const [a, f] = w.flies,
      b = a.brain,
      t = a.thirstCandidate,
      z = t.court,
      r = a.reproductive,
      s = r.song
    const measure = [w.ms, a.x, a.y, a.z, a.yaw, f?.x, f?.y, f?.yaw, a.command.grip, s.left, s.right, a.nextSong]
    const read = {
      pc: max(...z.pc),
      mean: z.pcActivity,
      voice: a.nextSong,
      wing: max(s.left, s.right),
      pip: max(...s.pip),
      fg: t.circuit.gng458,
      press: s.pressure,
      t1: max(...r.engagement.terminal.foreForce),
      aperture: f?.reproductive.valve.open ?? 0,
    }
    for (const k of Object.keys(peak)) peak[k] = max(peak[k], read[k])
    if (
      abs(b.P1 - z.pcActivity) > 1e-12 ||
      b.rest !== t.circuit.sleepRest ||
      !Number.isFinite(a.e + a.x + a.thermal.water)
    )
      mismatch++
    if (f && f.brain.ovi !== f.brain.banc.bend) mismatch++
    h.update(JSON.stringify(measure))
    if (i < 10 || i % 10 === 9) samples.push({ i, ...read, measure, digest: h.copy().digest('hex').slice(0, 14) })
  }
  return { mode, steps, mismatch, peak, restored, error: w.maxError, samples, digest: h.digest('hex') }
}
const tests = {
  clean: {},
  forbid: {},
  P1: { P1: true },
  byId: { bodyIds: allPC },
  restore: {},
  alone: {},
  aloneSmell: { smell: true },
  aloneOrient: { orientationIN: true },
  aloneAfferents: { aspAfferents: true },
}
for (const [name, cut] of Object.entries(tests)) {
  if (name === 'forbid') {
    Brain.prototype.update = reject
    Brain.prototype.chemistry = reject
  }
  try {
    const r = (arms[name] = run(name, cut, name.startsWith('alone') ? 300 : 120))
    console.log('[cycle]', name, r.mismatch, r.digest.slice(0, 12), r.peak.pc, r.peak.voice, r.peak.wing)
    save()
  } finally {
    Brain.prototype.update = previous
    Brain.prototype.chemistry = oldChem
  }
  globalThis.gc?.()
}
report.checks = {
  noLegacy: arms.clean.digest === arms.forbid.digest,
  singleState: Object.values(arms).every((x) => !x.mismatch),
  separateIds: arms.byId.peak.pc === 0 && arms.P1.peak.pc === 0 && arms.P1.digest === arms.byId.digest,
  restore: arms.restore.restored === 1 && arms.restore.digest === arms.clean.digest,
  effective: arms.clean.peak.pc > 0 && arms.clean.digest !== arms.P1.digest,
  quiet: arms.alone.peak.pc === 0 && arms.alone.peak.voice === 0,
  finite: Object.values(arms).every((r) => r.error < 1e-5 && Object.values(r.peak).every(Number.isFinite)),
}
report.complete = true
report.allPassed = Object.values(report.checks).every(Boolean)
save()
console.log(report.checks)
if (!report.allPassed) process.exitCode = 1
