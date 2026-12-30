// Phase 15CE landing & transient wing-feedback time-course study.
// Branches from 2710 ms on stage19mm and freeFloor (intact, 270 ms tdtWing cut,
// sustained tdtWing cut) to 7000 ms, recording footLoad, wingCS, snpp30Out,
// AN19B001 (upper), raiseAtPower, ifm, thoracic Ca (DLM/DVM), stroke, liftUN,
// and third-axillary iii1/iii3.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { diskLab } from '../radial/disk.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const makeWorld = (height) => {
  const cfg = diskLab({ rv: 20 })
  cfg.limits = { x: 52, y: 32, z: 38 }
  const w = new CandidateRoom(cfg)
  if (height > 0) attachPlatform(w, height)
  return { w }
}

const sampleMs = new Set()
for (let t = 2710; t <= 3100; t += 20) sampleMs.add(t)
for (const t of [3200, 3400, 3600, 3710, 3980, 4500, 5500, 7000]) sampleMs.add(t)

function runSurface(height) {
  const tag = `landing-tc-${height}`
  const base = makeWorld(height)
  for (let k = 0; k < 271; k++) base.w.step()
  assert.equal(base.w.ms, 2710)
  const snap = saveCandidate(base, tag)

  const runBranch = (name, cutDurationMs) => {
    const state = restoreCandidate(snap, () => makeWorld(height), tag)
    const w = state.w,
      a = w.flies[0],
      f = a.brain.wings,
      q = a.thirstCandidate.wingPower
    const frames = []
    let firstSupportMs = null,
      firstQuietMs = null,
      supportedMs = 0,
      minIfm = 1e9,
      reboundIfm = 0
    for (let k = 0; k < 429; k++) {
      const cutActive = cutDurationMs > 0 && w.ms < 2710 + cutDurationMs
      w.cut.tdtWing = cutActive
      w.step()
      const sup = !!a.physical.support
      if (sup) {
        firstSupportMs ??= w.ms
        supportedMs += 10
      }
      const ifm = avg(f.ifm)
      if (ifm < minIfm) minIfm = ifm
      if (cutDurationMs === 270 && w.ms >= 3000 && ifm > reboundIfm) reboundIfm = ifm
      if (firstQuietMs === null && a.body.stroke < 0.01) firstQuietMs = w.ms
      if (sampleMs.has(w.ms)) {
        frames.push({
          ms: w.ms,
          cut: cutActive,
          z: r(a.z, 3),
          vz: r(a.vz, 2),
          footLoad: r(a.mech.foot, 4),
          support: sup,
          wingCS: r(avg(f.wingCS), 4),
          snpp30Out: r(avg(q.wingInhibition?.outgoing), 4),
          upper: r(avg(a.brain.environment.flight.upper), 4),
          raiseAtPower: r(avg(q.raiseAtPower), 4),
          ifm: r(ifm, 4),
          caDlm: r(0.5 * (a.body.groups[0] + a.body.groups[2]), 4),
          caDvm: r(0.5 * (a.body.groups[1] + a.body.groups[3]), 4),
          stroke: r(a.body.stroke, 4),
          liftUN: r(a.body.fl + a.body.fr, 3),
          iii1: r(avg(q.hinge?.rate?.iii1), 4),
          iii3: r(avg(q.hinge?.rate?.iii3), 4),
        })
      }
    }
    return {
      branch: name,
      height,
      cutDurationMs,
      firstSupportMs,
      firstQuietMs,
      supportedMs,
      minIfm: r(minIfm, 4),
      reboundIfmAfter3000: cutDurationMs === 270 ? r(reboundIfm, 4) : null,
      frames,
    }
  }

  return [
    runBranch(height ? 'stage19mm_intact' : 'freeFloor_intact', 0),
    runBranch(height ? 'stage19mm_tdtWing_270ms' : 'freeFloor_tdtWing_270ms', 270),
    runBranch(height ? 'stage19mm_tdtWing_sustained' : 'freeFloor_tdtWing_sustained', 4290),
  ]
}

const runs = [...runSurface(19), ...runSurface(0)]
const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  branchPointMs: 2710,
  endMs: 7000,
  runs,
}
const dest = process.argv[2] ?? 'results/audit/phase15ce_landing_timecourse.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  summary: runs.map((x) => ({
    branch: x.branch,
    firstSupportMs: x.firstSupportMs,
    firstQuietMs: x.firstQuietMs,
    supportedMs: x.supportedMs,
    minIfm: x.minIfm,
    reboundIfmAfter3000: x.reboundIfmAfter3000,
  })),
}, null, 2))
