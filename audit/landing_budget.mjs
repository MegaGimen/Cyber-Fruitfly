// Quantitative synaptic current budget driving f.ifm during free flight,
// 19 mm rising-stage tarsal support, acute wingCS cut, and acute ifm cut.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'
import { diskLab } from '../radial/disk.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

function runArm(name, stageHeightMm, cut, acuteMs, sampleTimes) {
  const cfg = diskLab({ rv: 20 })
  cfg.limits = { x: 52, y: 32, z: 38 }
  const w = new CandidateRoom(cfg, { cut: acuteMs ? {} : cut })
  if (stageHeightMm > 0) attachPlatform(w, stageHeightMm)
  const a = w.flies[0], f = a.brain.wings, z = a.thirstCandidate.wingPower
  const maxMs = Math.max(...sampleTimes)
  const rows = []
  for (let k = 1; k <= maxMs / 10; k++) {
    if (acuteMs && w.ms === acuteMs) Object.assign(w.cut, cut)
    w.step()
    if (sampleTimes.has(w.ms)) {
      rows.push({
        ms: w.ms,
        z: r(a.z, 2),
        sup: +!!a.physical.support,
        pads: r(avg(a.stimulus.pads), 3),
        stroke: r(a.body.stroke, 3),
        ifm: r(avg(f.ifm), 3),
        uIfm: r(avg(z.u.ifm), 2),
        fbIfm: r(avg(z.feedback.u.ifm), 2),
        raiseAtPower: r(avg(z.raiseAtPower), 3),
        wingsIN: r(avg(f.wingsIN), 3),
        drive: r(avg(f.drive), 3),
        boost: r(avg(f.boost), 3),
        tect: r(avg(f.tect), 3),
        restrict: r(avg(f.restrict), 3),
        dvmIN: r(avg(f.dvmIN), 3),
        swerve: r(avg(f.swerve), 3),
        wingCS: r(avg(z.wingCS), 3),
        in17: r(avg(z.wingInhibition.v), 3),
        wingInh: r(avg(z.wingInhibition.inhibition), 2),
        wingOut: r(avg(z.wingInhibition.outgoing), 3),
        moon: r(avg(f.moon), 3),
        land: r(avg(f.land), 3),
        iii1: r(avg(z.hinge.rate.iii1), 3),
        iii3: r(avg(z.hinge.rate.iii3), 3),
      })
    }
  }
  return { name, stageHeightMm, cut, acuteMs: acuteMs ?? null, rows }
}

const arms = [
  runArm('free_flight', 0, {}, null, new Set([500, 1500, 2000, 2650])),
  runArm('stage19mm_support', 19, {}, null, new Set([2650, 2750, 2800, 2850, 2900, 2950, 3050])),
  runArm('wingCS_acute2s', 0, { wingCS: true }, 2000, new Set([1990, 2050, 2200, 2380, 2600, 2820])),
  runArm('noIFM_acute2s', 0, { ifm: true }, 2000, new Set([1990, 2050, 2300, 2750])),
]

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  note: 'Decomposes presynaptic pools and wingCS/Moonlander/axillary currents sustaining f.ifm during 19 mm stage support vs acute wingCS/ifm cuts.',
  arms,
}
const dest = process.argv[2] ?? 'results/audit/phase15cc_landing_budget.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, gitHead: out.gitHead, arms: arms.map((a) => ({ name: a.name, rows: a.rows.length, lastIfm: a.rows.at(-1).ifm, lastStroke: a.rows.at(-1).stroke })) }, null, 2))
