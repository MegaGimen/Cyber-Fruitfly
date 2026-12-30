// Same-state branching AN19B001 / landing-circuit study from ms=2710.
// Compares both stage19mm and freeFloor across targeted pathway cuts,
// recording normalized per-cell inputs without double-counting fbIfm.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { diskLab } from '../radial/disk.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const branchMs = 2710
const endMs = 7000
const stepsAfter = (endMs - branchMs) / 10

const armDefs = [
  ['control', {}],
  ['cut_wingCS', { wingCS: true }],
  ['cut_raiseToPower', { raiseToPower: true }],
  ['cut_tdtWing', { tdtWing: true }],
  ['cut_priorWingSet', { priorWingSet: true }],
  ['cut_moon', { moon: true }],
  ['cut_noWingGABA', { noWingGABA: true }],
]

function runEnv(envName, stageHeightMm) {
  const make = () => {
    const cfg = diskLab({ rv: 20 })
    cfg.limits = { x: 52, y: 32, z: 38 }
    const w = new CandidateRoom(cfg)
    if (stageHeightMm > 0) attachPlatform(w, stageHeightMm)
    return { w }
  }
  const base = make()
  for (let k = 0; k < branchMs / 10; k++) base.w.step()
  assert.equal(base.w.ms, branchMs)
  const snap = saveCandidate(base, `land-${envName}-2710`)
  const rows = []

  for (const [arm, cut] of armDefs) {
    const st = restoreCandidate(snap, make, `land-${envName}-2710`)
    const w = st.w, a = w.flies[0], f = a.brain.wings, z = a.thirstCandidate.wingPower
    Object.assign(w.cut, cut)
    let firstSupportMs = null, supportMs = 0, firstQuietMs = null
    let snapAt2800 = null, snapAt3100 = null
    for (let k = 0; k < stepsAfter; k++) {
      w.step()
      if (a.physical.support) {
        firstSupportMs ??= w.ms
        supportMs += 10
      }
      if (firstQuietMs === null && a.body.stroke < 0.01) firstQuietMs = w.ms
      const rec = () => ({
        ms: w.ms,
        z: r(a.z, 2),
        sup: +!!a.physical.support,
        pads: r(avg(a.stimulus.pads), 3),
        stroke: r(a.body.stroke, 3),
        wingCS: r(avg(z.wingCS), 3),
        moon: r(avg(f.moon), 3),
        upper: r(avg(a.brain.environment.flight.upper), 3),
        qURaise: r(avg(z.u.raise), 3),
        raiseAtPower: r(avg(z.raiseAtPower), 3),
        ifm: r(avg(f.ifm), 3),
        in17: r(avg(z.wingInhibition.v), 3),
        wingOut: r(avg(z.wingInhibition.outgoing), 3),
      })
      if (w.ms === 2800) snapAt2800 = rec()
      if (w.ms === 3100) snapAt3100 = rec()
    }
    rows.push({
      env: envName,
      arm,
      cut,
      firstSupportMs,
      supportMs,
      firstQuietMs,
      contactToQuietMs: firstSupportMs !== null && firstQuietMs !== null ? firstQuietMs - firstSupportMs : null,
      endZ: r(a.z, 2),
      endStroke: r(a.body.stroke, 4),
      at2800: snapAt2800,
      at3100: snapAt3100,
    })
    globalThis.gc?.()
  }
  return rows
}

const stage19mm = runEnv('stage19mm', 19)
const freeFloor = runEnv('freeFloor', 0)

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  branchMs,
  endMs,
  note: 'All arms fork from exact 2710 ms checkpoints on stage19mm and freeFloor. Does not double-count fbIfm (already inside z.u.ifm).',
  stage19mm,
  freeFloor,
}
const dest = process.argv[2] ?? 'results/audit/phase15cd_landing_an19.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  stage19mm: stage19mm.map((x) => ({ arm: x.arm, sup1: x.firstSupportMs, quiet: x.firstQuietMs, dt: x.contactToQuietMs, endStroke: x.endStroke })),
  freeFloor: freeFloor.map((x) => ({ arm: x.arm, sup1: x.firstSupportMs, quiet: x.firstQuietMs, dt: x.contactToQuietMs, endStroke: x.endStroke })),
}, null, 2))
