// Phase 15CF same-state pre-contact short-window branching study for the
// MaleCNS launch <-> court fast-NT bridge (`thirst_circuit/launch_court.mjs`).
//
// Branches from exact identical pre-contact checkpoints (`orchard` at 200 ms,
// `court` at 250 ms) so every arm starts from identical body pose, contact
// history, and neural state. Records:
//   - per-direction E/I current budgets (explicitly noting `engage` uses raw
//     signed contacts while `pc`/`pip`/`pmp`/`launch` use intact `fullIn`)
//   - contact opportunity (`frontLegMs`, `minSepMm`, snapshots at +200/+500/+1500 ms)
//   - female acoustic reception & VPO/opening
//   - bilateral male song (`pIP10`, `hg`), `aSP22` firing, curl, clasp, engagement
//   - cell-level launch rate diffs (intact vs noCourtToLaunch) + `launch>middle` targets
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { setup } from '../unified/scenes.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { addCourtToLaunch, addLaunchToCourt } from '../thirst_circuit/launch_court.mjs'
import rec from '../thirst_circuit/recruitment.json' with { type: 'json' }
import courtDb from '../thirst_circuit/court_inputs.json' with { type: 'json' }
import social from '../thirst_circuit/social.json' with { type: 'json' }

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const branchDefs = [
  ['intact', {}],
  ['noLaunchCourt', { noLaunchCourt: true }],
  ['noCourtToLaunch', { noCourtToLaunch: true }],
  ['noLaunchToCourt', { noLaunchToCourt: true }],
  ['noLaunchCourtExc', { noLaunchCourtExc: true }],
  ['noLaunchCourtInh', { noLaunchCourtInh: true }],
  ['noLaunchToPc', { noLaunchToPc: true }],
  ['noLaunchToPip', { noLaunchToPip: true }],
  ['noLaunchToEngage', { noLaunchToEngage: true }],
]

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI
  while (a < -Math.PI) a += 2 * Math.PI
  return a
}

function relHeading(m, f) {
  return wrapAngle(Math.atan2(f.y - m.y, f.x - m.x) - m.yaw)
}

function runSceneBranches(sceneName, makeWorld, branchMs, windowMs, extraLongMs = 0) {
  const base = { w: makeWorld() }
  const preTicks = Math.round(branchMs / 10)
  for (let k = 0; k < preTicks; k++) base.w.step()
  assert.equal(base.w.ms, branchMs)
  const snap = saveCandidate(base, `lc-branch-${sceneName}-${branchMs}`)
  const windowTicks = Math.round(windowMs / 10)
  const snapTicks = new Set([20, 50, windowTicks])

  const branches = []
  for (const [arm, cut] of branchDefs) {
    const st = restoreCandidate(snap, () => ({ w: makeWorld() }), `lc-branch-${sceneName}-${branchMs}`)
    const w = st.w
    Object.assign(w.cut, cut)
    const m = w.flies.find((a) => a.sex === 'M')
    const f = w.flies.find((a) => a.sex === 'F')
    const link = w.links.find((l) => l.male === m && l.female === f)
    const s = m.reproductive.song
    const e = m.reproductive.engagement
    const q = m.thirstCandidate

    const c2lBuf = new Float64Array(q.launch.rate.length)
    const l2cBuf = {
      pc: new Float64Array(social.groups.pc.length),
      pip: new Float64Array(social.groups.pip.length),
      pmp: new Float64Array(social.groups.pmp.length),
      engage: new Float64Array(social.groups.engage.length),
    }
    const ei = {
      courtToLaunch: { unit: 'normalized_by_launchFullIn', excSum: 0, inhSum: 0 },
      launchToPc: { unit: 'normalized_by_targetFullIn', excSum: 0, inhSum: 0 },
      launchToPip: { unit: 'normalized_by_targetFullIn', excSum: 0, inhSum: 0 },
      launchToPmp: { unit: 'normalized_by_targetFullIn', excSum: 0, inhSum: 0 },
      launchToEngage: { unit: 'raw_signed_contacts', excSum: 0, inhSum: 0 },
    }
    const accum = (bucket, arr) => {
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] > 0) bucket.excSum += arr[i]
        else if (arr[i] < 0) bucket.inhSum += arr[i]
      }
    }

    let minSepMm = 1e6
    let frontLegMs = 0
    let engagedMs = 0
    const aspSpikes = [0, 0]
    const pkPipLR = [0, 0]
    const pkHgLR = [0, 0]
    const pkAspLR = [0, 0]
    let pkEmit = 0
    let pkCurl = 0
    let pkClasp = 0
    let pkHear = 0
    let pkVpo = 0
    let pkOpen = 0
    const snapshots = {}

    for (let k = 1; k <= windowTicks; k++) {
      w.step()
      addCourtToLaunch(m, c2lBuf.fill(0), w.cut)
      accum(ei.courtToLaunch, c2lBuf)
      addLaunchToCourt(m, 'pc', l2cBuf.pc.fill(0), w.cut)
      accum(ei.launchToPc, l2cBuf.pc)
      addLaunchToCourt(m, 'pip', l2cBuf.pip.fill(0), w.cut)
      accum(ei.launchToPip, l2cBuf.pip)
      addLaunchToCourt(m, 'pmp', l2cBuf.pmp.fill(0), w.cut)
      accum(ei.launchToPmp, l2cBuf.pmp)
      addLaunchToCourt(m, 'engage', l2cBuf.engage.fill(0), w.cut)
      accum(ei.launchToEngage, l2cBuf.engage)

      const sep = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
      if (sep < minSepMm) minSepMm = sep
      if ((m.stimulus?.sites ?? []).some((x) => x.donor === f.id && (x.leg === 0 || x.leg === 1))) frontLegMs += 10
      pkPipLR[0] = Math.max(pkPipLR[0], s.pip[0])
      pkPipLR[1] = Math.max(pkPipLR[1], s.pip[1])
      if (s.hg?.length >= 2) {
        pkHgLR[0] = Math.max(pkHgLR[0], s.hg[0])
        pkHgLR[1] = Math.max(pkHgLR[1], s.hg[1])
      }
      pkEmit = Math.max(pkEmit, m.muscle.song)
      pkAspLR[0] = Math.max(pkAspLR[0], e.engage[0])
      pkAspLR[1] = Math.max(pkAspLR[1], e.engage[1])
      aspSpikes[0] += e.terminal.events[0]
      aspSpikes[1] += e.terminal.events[1]
      pkCurl = Math.max(pkCurl, e.curl)
      pkClasp = Math.max(pkClasp, link.seal.clasp)
      if (link.seal.engaged) engagedMs += 10
      const hear = f.thirstCandidate?.hearing?.power ?? 0
      if (hear > pkHear) pkHear = hear
      const banc = f.brain?.banc
      if (banc) {
        pkVpo = Math.max(pkVpo, ...banc.vpo)
        pkOpen = Math.max(pkOpen, banc.aperture)
      }
      if (snapTicks.has(k)) {
        snapshots[`+${k * 10}ms`] = {
          ms: w.ms,
          sepMm: r(sep, 3),
          relHeadingRad: r(relHeading(m, f), 4),
          mx: r(m.x, 3),
          my: r(m.y, 3),
          yaw: r(m.yaw, 4),
          pipMax: r(Math.max(s.pip[0], s.pip[1]), 4),
          emit: r(m.muscle.song, 4),
          frontLegMs,
        }
      }
    }

    const eiMean = Object.fromEntries(
      Object.entries(ei).map(([k, v]) => [
        k,
        {
          unit: v.unit,
          excMeanPerFrame: r(v.excSum / windowTicks, 4),
          inhMeanPerFrame: r(v.inhSum / windowTicks, 4),
          netMeanPerFrame: r((v.excSum + v.inhSum) / windowTicks, 4),
        },
      ]),
    )

    branches.push({
      arm,
      cut,
      frontLegMs,
      minSepMm: r(minSepMm, 3),
      peakPipLR: [r(pkPipLR[0], 4), r(pkPipLR[1], 4)],
      peakHgLR: [r(pkHgLR[0], 4), r(pkHgLR[1], 4)],
      peakEmission: r(pkEmit, 4),
      peakAspLR: [r(pkAspLR[0], 4), r(pkAspLR[1], 4)],
      aspSpikesLR: aspSpikes,
      peakCurl: r(pkCurl, 4),
      peakClasp: r(pkClasp, 4),
      engagedMs,
      peakFemaleHearing: r(pkHear, 4),
      peakFemaleVPO: r(pkVpo, 4),
      peakFemaleOpening: r(pkOpen, 4),
      eiBudget: eiMean,
      snapshots,
    })
    globalThis.gc?.()
  }

  // Optional longer trajectory-divergence check (intact vs noLaunchCourt)
  let longDivergence = null
  if (extraLongMs > 0) {
    const longTicks = Math.round(extraLongMs / 10)
    const a1 = restoreCandidate(snap, () => ({ w: makeWorld() }), `lc-branch-${sceneName}-${branchMs}`)
    const a2 = restoreCandidate(snap, () => ({ w: makeWorld() }), `lc-branch-${sceneName}-${branchMs}`)
    a2.w.cut.noLaunchCourt = true
    const m1 = a1.w.flies.find((a) => a.sex === 'M'), f1 = a1.w.flies.find((a) => a.sex === 'F')
    const m2 = a2.w.flies.find((a) => a.sex === 'M'), f2 = a2.w.flies.find((a) => a.sex === 'F')
    let firstPosDiffMs = null
    let firstSepDiffMs = null
    let maxEmit1 = 0, maxEmit2 = 0, fl1 = 0, fl2 = 0
    const marks = {}
    for (let k = 1; k <= longTicks; k++) {
      a1.w.step()
      a2.w.step()
      const posDiff = Math.hypot(m1.x - m2.x, m1.y - m2.y)
      const sep1 = Math.hypot(m1.x - f1.x, m1.y - f1.y)
      const sep2 = Math.hypot(m2.x - f2.x, m2.y - f2.y)
      if (firstPosDiffMs === null && posDiff > 0.01) firstPosDiffMs = a1.w.ms
      if (firstSepDiffMs === null && Math.abs(sep1 - sep2) > 0.01) firstSepDiffMs = a1.w.ms
      maxEmit1 = Math.max(maxEmit1, m1.muscle.song)
      maxEmit2 = Math.max(maxEmit2, m2.muscle.song)
      if ((m1.stimulus?.sites ?? []).some((x) => x.donor === f1.id && (x.leg === 0 || x.leg === 1))) fl1 += 10
      if ((m2.stimulus?.sites ?? []).some((x) => x.donor === f2.id && (x.leg === 0 || x.leg === 1))) fl2 += 10
      if (k % 50 === 0 || k === longTicks) {
        marks[`+${k * 10}ms`] = {
          ms: a1.w.ms,
          posDiffMm: r(posDiff, 4),
          yawDiffRad: r(wrapAngle(m1.yaw - m2.yaw), 4),
          sepDiffMm: r(sep1 - sep2, 4),
          emitIntact: r(m1.muscle.song, 4),
          emitOff: r(m2.muscle.song, 4),
          flMsIntact: fl1,
          flMsOff: fl2,
        }
      }
    }
    longDivergence = {
      windowMs: extraLongMs,
      firstPosDiffOver0p01MmMs: firstPosDiffMs,
      firstSepDiffOver0p01MmMs: firstSepDiffMs,
      peakEmitIntact: r(maxEmit1, 4),
      peakEmitOff: r(maxEmit2, 4),
      frontLegMsIntact: fl1,
      frontLegMsOff: fl2,
      marks,
    }
    globalThis.gc?.()
  }

  // Cell-level launch rate diff (intact - noCourtToLaunch over first 1000 ms)
  const diffTicks = 100
  const d1 = restoreCandidate(snap, () => ({ w: makeWorld() }), `lc-branch-${sceneName}-${branchMs}`)
  const d2 = restoreCandidate(snap, () => ({ w: makeWorld() }), `lc-branch-${sceneName}-${branchMs}`)
  d2.w.cut.noCourtToLaunch = true
  const dm1 = d1.w.flies.find((a) => a.sex === 'M')
  const dm2 = d2.w.flies.find((a) => a.sex === 'M')
  const acc = new Float64Array(rec.local.length)
  for (let k = 0; k < diffTicks; k++) {
    d1.w.step()
    d2.w.step()
    const r1 = dm1.thirstCandidate.launch.rate
    const r2 = dm2.thirstCandidate.launch.rate
    for (let i = 0; i < r1.length; i++) acc[i] += r1[i] - r2[i]
  }
  const diffs = []
  for (let i = 0; i < acc.length; i++) {
    const meanD = acc[i] / diffTicks
    if (Math.abs(meanD) > 1e-4) {
      diffs.push({
        slot: i,
        gid: rec.local[i],
        bodyId: rec.ids[i][0],
        type: rec.ids[i][1],
        meanDRate: r(meanD, 5),
      })
    }
  }
  diffs.sort((a, b) => Math.abs(b.meanDRate) - Math.abs(a.meanDRate))
  const top15 = diffs.slice(0, 15)
  const topGids = new Set(top15.map((x) => x.gid))
  const lm = courtDb.edges['launch>middle'] ?? []
  const targetsByGid = new Map()
  for (let p = 0; p < lm.length; p += 3) {
    const dst = lm[p], src = lm[p + 1], w = lm[p + 2]
    const gid = courtDb.groups.launch[src]
    if (!topGids.has(gid)) continue
    const midGid = courtDb.groups.middle[dst]
    const arr = targetsByGid.get(gid) ?? []
    arr.push([courtDb.cells[midGid][1], w])
    targetsByGid.set(gid, arr)
  }
  for (const row of top15) {
    const list = (targetsByGid.get(row.gid) ?? []).sort((a, b) => b[1] - a[1])
    row.ntSign = courtDb.cells[row.gid]?.[3] ?? null
    row.launchToMiddlePairs = list.length
    row.launchToMiddleContacts = list.reduce((s, x) => s + x[1], 0)
    row.topMiddleTargets = list.slice(0, 6).map(([t, w]) => `${t}:${w}`)
  }
  globalThis.gc?.()

  return {
    scene: sceneName,
    branchMs,
    windowMs,
    branches,
    longDivergence,
    cellDiffWindowMs: diffTicks * 10,
    topChangedLaunchCells: top15,
  }
}

const orchard = runSceneBranches('orchard', () => new CandidateRoom(setup('orchard'), { cut: {} }), 200, 1500, 0)
const court = runSceneBranches('court', () => new CandidateRoom(prepare('court'), { cut: {} }), 250, 1500, 3000)

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  note: 'Same-state pre-contact branching. Predicted NT signs from ntsign.bin, contact counts from MaleCNS v1.0. engage branch uses raw signed contacts (matching P[pc>engage]); pc/pip/pmp/launch divide by intact fullIn.',
  orchard,
  court,
}

const dest = process.argv[2] ?? 'results/audit/phase15cf_launch_court_branch.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  orchardSummary: orchard.branches.map((b) => ({
    arm: b.arm,
    flMs: b.frontLegMs,
    emit: b.peakEmission,
    hear: b.peakFemaleHearing,
    clasp: b.peakClasp,
    spk: b.aspSpikesLR,
  })),
  courtSummary: court.branches.map((b) => ({
    arm: b.arm,
    flMs: b.frontLegMs,
    emit: b.peakEmission,
    hear: b.peakFemaleHearing,
    clasp: b.peakClasp,
    spk: b.aspSpikesLR,
  })),
  courtLongDivergence: {
    firstPosDiffOver0p01MmMs: court.longDivergence.firstPosDiffOver0p01MmMs,
    firstSepDiffOver0p01MmMs: court.longDivergence.firstSepDiffOver0p01MmMs,
    peakEmitIntact: court.longDivergence.peakEmitIntact,
    peakEmitOff: court.longDivergence.peakEmitOff,
  },
}, null, 2))
