// Female BANC neurons have their own 64-bit names. Male bodyIds in a
// lesion are not translated into female pC1 cuts.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { setup } from '../unified/scenes.mjs'
import { femaleAfferents, femaleDescending } from '../thirst_circuit/female_link.mjs'
import db from '../thirst_circuit/female_link.json' with { type: 'json' }
import pc from '../thirst_circuit/social.json' with { type: 'json' }
import launch from '../thirst_circuit/recruitment.json' with { type: 'json' }
import core from '../thirst_circuit/circuit.json' with { type: 'json' }
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const arg = process.argv.indexOf('--out')
const allPC = pc.groups.pc.map((i) => pc.cells[i][0])
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'unified'),
  excluded: db.omitted.length,
  edges: db.edges.length,
  contacts: db.contacts,
  sources: db.sources.map((n) => n.slice(0, 3)),
  arms: {},
  scope:
    'Single females carrying the BANC reproductive circuit. Compare free response to omission of male addresses vs withdrawal of BANC inputs.',
}
const { arms } = report
function currents(rates, mask = {}) {
  const brain = rates ? { banc: { pC1: rates } } : {}
  const current = new Float64Array(launch.local.length)
  const d = {
    real: { synapses: new Float64Array(core.unified.nodes.length) },
    reference: { synapses: new Float64Array(core.unified.nodes.length) },
  }
  femaleAfferents({ brain }, current, mask)
  femaleDescending({ brain }, d, mask)
  return { current, local: d.real.synapses, ref: d.reference.synapses }
}
const total = (x) => x.reduce((v, r) => v + Math.abs(r), 0)
const drive = (q) => total(q.current) + total(q.local) + total(q.ref)
let count = 0
for (let j = 0; j < db.sources.length; j++) {
  const x = new Float64Array(db.sources.length)
  x[j] = 1
  const { current, local } = currents(x)
  for (const [n, k, i, weight] of db.edges) {
    if (n !== j) continue
    assert.ok(Math.abs((k === 'relay' ? current[i] * 125 : local[i]) - weight) < 1e-10)
    count++
  }
}
const all = new Float64Array(db.sources.length).fill(1)
const raw = currents(all)
function run(cut) {
  const cfg = setup('openFed')
  cfg.flies = [{ ...cfg.flies[0], sex: 'F' }]
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    c = a.thirstCandidate
  const h = createHash('sha256'),
    vectors = createHash('sha256')
  let missing = 0,
    pk = 0,
    ipsi = 0,
    off = 0
  for (let i = 0; i < 80; i++) {
    w.step()
    const f = a.brain.banc.pC1
    pk = Math.max(pk, ...f)
    const expected = currents(f, cut)
    ipsi = Math.max(ipsi, total(expected.local))
    for (const [j] of db.omitted) if (c.launch.rate[j] !== 0) missing++
    for (let k = 0; k < f.length; k++) if (!Number.isFinite(f[k])) off++
    vectors.update(Buffer.from(c.launch.rate.buffer, c.launch.rate.byteOffset, c.launch.rate.byteLength))
    h.update(JSON.stringify([a.x, a.y, a.z, a.yaw, ...a.brain.legs.impulse, a.stats.foodNL, a.stats.waterNL]))
  }
  console.log('[BANC]', Object.keys(cut).join(','), missing, pk, ipsi, w.maxError)
  return { missing, off, pk, ipsi, maxError: w.maxError, body: h.digest('hex'), neural: vectors.digest('hex') }
}
for (const [key, mask] of Object.entries({
  intact: {},
  byClass: { P1: true },
  byId: { bodyIds: allPC },
  noOutput: { femalePcOutputs: true },
  femalePC: { pC1: true },
  restore: {},
})) {
  arms[key] = run(mask)
  globalThis.gc?.()
}
const v = arms.intact,
  same = (r) => r.neural === v.neural && r.body === v.body
report.checks = {
  unique:
    db.sources.every(([id]) => typeof id === 'string' && id.length > 15) &&
    new Set(db.addresses.map((e) => e[0] + '>' + e[1])).size === db.edges.length,
  projection: count === db.edges.length && total(raw.current) > 0 && total(raw.local) > 0,
  silentWithoutSource: drive(currents(all, { femalePcOutputs: true })) === 0 && drive(currents(null)) === 0,
  allMasked: Object.values(arms).every((r) => r.off === 0 && r.missing === 0 && r.maxError < 1e-5),
  intactFemale: v.pk > 0 && v.ipsi > 0 && arms.femalePC.pk === 0 && arms.noOutput.ipsi === 0,
  independent: same(arms.byClass) && same(arms.byId),
  downstream: arms.noOutput.neural !== v.neural && arms.noOutput.body !== v.body,
  exact: same(arms.restore),
}
report.allPassed = Object.values(report.checks).every(Boolean)
if (arg >= 0) writeFileSync(process.argv[arg + 1], JSON.stringify(report, null, 2) + '\n')
console.log(report.checks)
if (!report.allPassed) process.exitCode = 1
