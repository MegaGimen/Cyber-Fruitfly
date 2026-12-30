// Phase 15CF focused study of the omitted MaleCNS launch <-> court fast-NT bridge.
// Compares intact vs targeted lesions vs deterministic replay vs true mid-run live
// cut+reconnect on orchard, court, rivals (both males read individually), openFed,
// and 3 fresh unseen pair initial states. Distinguishes null (N/A) from numeric 0.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { setup } from '../unified/scenes.mjs'
import { launchCourtStats, addCourtToLaunch, addLaunchToCourt } from '../thirst_circuit/launch_court.mjs'
import social from '../thirst_circuit/social.json' with { type: 'json' }

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const pc16Set = social.views.pc16
const pc14aSet = social.groups.pc.flatMap((gid, i) => (social.cells[gid][1] === 'pC1_14a' ? [i] : []))

function makeUnseenCourtConfig(seed, distMm, yawDelta) {
  const cfg = structuredClone(prepare('court'))
  cfg.seed = seed
  const m = cfg.flies.find((x) => x.sex === 'M')
  const f = cfg.flies.find((x) => x.sex === 'F')
  m.x = f.x - distMm * Math.cos(f.yaw + yawDelta)
  m.y = f.y - distMm * Math.sin(f.yaw + yawDelta)
  m.yaw = Math.atan2(f.y - m.y, f.x - m.x) + yawDelta * 0.5
  return cfg
}

function runArm(name, cfg, cut = {}, ticks = 1500, livePulse = false) {
  const w = new CandidateRoom(cfg, { cut: { ...cut } })
  const maleList = w.flies.filter((a) => a.sex === 'M')
  const f = w.flies.find((a) => a.sex === 'F') ?? null
  const link = f ? w.links.find((l) => l.male === maleList[0] && l.female === f) : null
  const hasFemaleLink = Boolean(link)

  const mStats = maleList.map((m) => ({
    id: m.id,
    m,
    z: m.thirstCandidate.court,
    s: m.reproductive.song,
    e: m.reproductive.engagement,
    physH: sha(),
    neurH: sha(),
    pkP1: 0,
    pkP1Max: 0,
    pkPc16: 0,
    pkPc14a: 0,
    pkPip: 0,
    pkPmp: 0,
    pkSong: 0,
    pkEmit: 0,
    pkAsp: 0,
    aspSpikes: 0,
    pkCurl: 0,
  }))

  let minSepMm = hasFemaleLink ? 1e6 : null
  let frontLegMs = hasFemaleLink ? 0 : null
  let engagedMs = hasFemaleLink ? 0 : null
  let pkClasp = hasFemaleLink ? 0 : null
  let pkHear = hasFemaleLink ? 0 : null
  let pkVpo = hasFemaleLink ? 0 : null
  let pkOpen = hasFemaleLink ? 0 : null

  const c2lBuf = livePulse ? new Float64Array(maleList[0].thirstCandidate.launch.rate.length) : null
  const l2cBuf = livePulse
    ? {
        pc: new Float64Array(social.groups.pc.length),
        pip: new Float64Array(social.groups.pip.length),
        pmp: new Float64Array(social.groups.pmp.length),
        engage: new Float64Array(social.groups.engage.length),
      }
    : null
  const epochs = livePulse
    ? {
        before: { c2lAbs: 0, pcAbs: 0, pipAbs: 0, pmpAbs: 0, engageAbs: 0, frames: 0 },
        during: { c2lAbs: 0, pcAbs: 0, pipAbs: 0, pmpAbs: 0, engageAbs: 0, frames: 0 },
        after: { c2lAbs: 0, pcAbs: 0, pipAbs: 0, pmpAbs: 0, engageAbs: 0, frames: 0 },
      }
    : null
  const absSum = (arr) => {
    let acc = 0
    for (let i = 0; i < arr.length; i++) acc += Math.abs(arr[i])
    return acc
  }

  for (let k = 0; k < ticks; k++) {
    if (livePulse && k === 50) w.cut.noLaunchCourt = true
    if (livePulse && k === 80) delete w.cut.noLaunchCourt
    w.step()
    if (livePulse && k < 150) {
      const ep = epochs[k < 50 ? 'before' : k < 80 ? 'during' : 'after']
      const m0 = maleList[0]
      addCourtToLaunch(m0, c2lBuf.fill(0), w.cut)
      ep.c2lAbs += absSum(c2lBuf)
      for (const tk of ['pc', 'pip', 'pmp', 'engage']) {
        addLaunchToCourt(m0, tk, l2cBuf[tk].fill(0), w.cut)
        ep[tk + 'Abs'] += absSum(l2cBuf[tk])
      }
      ep.frames++
    }
    if (hasFemaleLink) {
      const m0 = maleList[0]
      const sep = Math.hypot(m0.x - f.x, m0.y - f.y, m0.z - f.z)
      if (sep < minSepMm) minSepMm = sep
      if ((m0.stimulus?.sites ?? []).some((x) => x.donor === f.id && (x.leg === 0 || x.leg === 1))) frontLegMs += 10
      const sig = f.thirstCandidate?.hearing?.power ?? 0
      if (sig > pkHear) pkHear = sig
      const banc = f.brain?.banc
      if (banc) {
        const vpo = Math.max(...banc.vpo)
        if (vpo > pkVpo) pkVpo = vpo
        if (banc.aperture > pkOpen) pkOpen = banc.aperture
      }
      if (link.seal.clasp > pkClasp) pkClasp = link.seal.clasp
      if (link.seal.engaged) engagedMs += 10
    }
    for (const st of mStats) {
      const { m, z, s, e } = st
      if (m.brain.P1 > st.pkP1) st.pkP1 = m.brain.P1
      for (let i = 0; i < z.pc.length; i++) if (z.pc[i] > st.pkP1Max) st.pkP1Max = z.pc[i]
      for (const i of pc16Set) if (z.pc[i] > st.pkPc16) st.pkPc16 = z.pc[i]
      for (const i of pc14aSet) if (z.pc[i] > st.pkPc14a) st.pkPc14a = z.pc[i]
      st.pkPip = Math.max(st.pkPip, s.pip[0], s.pip[1])
      st.pkPmp = Math.max(st.pkPmp, s.pmp[0], s.pmp[1])
      st.pkSong = Math.max(st.pkSong, m.brain.songMotor)
      st.pkEmit = Math.max(st.pkEmit, m.muscle.song)
      st.pkAsp = Math.max(st.pkAsp, e.engage[0], e.engage[1])
      st.aspSpikes += e.terminal.events[0] + e.terminal.events[1]
      st.pkCurl = Math.max(st.pkCurl, e.curl)
      if (k % 10 === 0 || k === ticks - 1) {
        st.physH.update(JSON.stringify([m.x, m.y, m.yaw, f?.x, f?.y, link?.seal.clasp, m.muscle.song]))
        st.neurH.update(JSON.stringify([m.brain.P1, s.pip[0], s.pip[1], e.engage[0], e.engage[1], e.terminal.events[0], e.terminal.events[1]]))
      }
    }
  }
  const malesOut = mStats.map((st) => ({
    id: st.id,
    peakP1Mean: r(st.pkP1, 4),
    peakP1MaxCell: r(st.pkP1Max, 4),
    peakPc16: r(st.pkPc16, 4),
    peakPc14a: r(st.pkPc14a, 4),
    peakPip: r(st.pkPip, 4),
    peakPmp: r(st.pkPmp, 4),
    peakSongMotor: r(st.pkSong, 4),
    peakEmission: r(st.pkEmit, 4),
    peakAspEngage: r(st.pkAsp, 4),
    aspSpikes: st.aspSpikes,
    peakCurl: r(st.pkCurl, 4),
    ejected: st.m.reproductive.store.ejected,
    physicalSha: st.physH.digest('hex'),
    neuralSha: st.neurH.digest('hex'),
  }))
  const m0Out = malesOut[0]
  globalThis.gc?.()
  const base = {
    arm: name,
    ticks,
    cut,
    hasFemaleLink,
    maleCount: malesOut.length,
    minSepMm: hasFemaleLink ? r(minSepMm, 2) : null,
    frontLegMs,
    peakP1Mean: m0Out.peakP1Mean,
    peakP1MaxCell: m0Out.peakP1MaxCell,
    peakPc16: m0Out.peakPc16,
    peakPc14a: m0Out.peakPc14a,
    peakPip: m0Out.peakPip,
    peakPmp: m0Out.peakPmp,
    peakSongMotor: m0Out.peakSongMotor,
    peakEmission: m0Out.peakEmission,
    peakAspEngage: m0Out.peakAspEngage,
    aspSpikes: m0Out.aspSpikes,
    peakCurl: m0Out.peakCurl,
    peakClasp: hasFemaleLink ? r(pkClasp, 4) : null,
    peakFemaleHearing: hasFemaleLink ? r(pkHear, 4) : null,
    peakFemaleVPO: hasFemaleLink ? r(pkVpo, 4) : null,
    peakFemaleOpening: hasFemaleLink ? r(pkOpen, 4) : null,
    engagedMs,
    ejected: m0Out.ejected,
    spermReceived: hasFemaleLink ? f.reproductive.tract.spermReceived : null,
    physicalSha: m0Out.physicalSha,
    neuralSha: m0Out.neuralSha,
  }
  if (malesOut.length > 1) base.males = malesOut
  if (livePulse) {
    base.livePulseEpochs = Object.fromEntries(
      Object.entries(epochs).map(([ep, v]) => [
        ep,
        {
          frames: v.frames,
          c2lAbs: r(v.c2lAbs, 4),
          pcAbs: r(v.pcAbs, 4),
          pipAbs: r(v.pipAbs, 4),
          pmpAbs: r(v.pmpAbs, 4),
          engageAbs: r(v.engageAbs, 4),
        },
      ]),
    )
  }
  return base
}

const orchardCfg = () => setup('orchard')
const orchardArms = [
  runArm('orchard_intact', orchardCfg(), {}, 3000),
  runArm('orchard_noLaunchCourt', orchardCfg(), { noLaunchCourt: true }, 3000),
  runArm('orchard_noCourtToLaunch', orchardCfg(), { noCourtToLaunch: true }, 3000),
  runArm('orchard_noLaunchToCourt', orchardCfg(), { noLaunchToCourt: true }, 3000),
  runArm('orchard_noLaunchToPip', orchardCfg(), { noLaunchToPip: true }, 3000),
  runArm('orchard_noLaunchToEngage', orchardCfg(), { noLaunchToEngage: true }, 3000),
  runArm('orchard_noLaunchToPc', orchardCfg(), { noLaunchToPc: true }, 3000),
  runArm('orchard_noLaunchExc', orchardCfg(), { noLaunchCourtExc: true }, 3000),
  runArm('orchard_noLaunchInh', orchardCfg(), { noLaunchCourtInh: true }, 3000),
  runArm('orchard_cut_aIPg7', orchardCfg(), { aIPg7: true }, 3000),
  runArm('orchard_cut_AVLP717m', orchardCfg(), { AVLP717m: true }, 3000),
  runArm('orchard_determinism', orchardCfg(), {}, 3000),
  runArm('orchard_live_reconnect', orchardCfg(), {}, 3000, true),
]
const detArm = orchardArms.find((x) => x.arm === 'orchard_determinism')
const liveArm = orchardArms.find((x) => x.arm === 'orchard_live_reconnect')
assert.equal(orchardArms[0].physicalSha, detArm.physicalSha, 'orchard determinism physical mismatch')
assert.equal(orchardArms[0].neuralSha, detArm.neuralSha, 'orchard determinism neural mismatch')
assert.ok(liveArm.livePulseEpochs.before.c2lAbs > 0 && liveArm.livePulseEpochs.before.pcAbs > 0)
assert.equal(liveArm.livePulseEpochs.during.c2lAbs, 0)
assert.equal(liveArm.livePulseEpochs.during.pcAbs, 0)
assert.ok(liveArm.livePulseEpochs.after.c2lAbs > 0 && liveArm.livePulseEpochs.after.pcAbs > 0)
assert.notEqual(liveArm.physicalSha, orchardArms[0].physicalSha, 'live reconnect trajectory should diverge from unperturbed intact')

const controlArms = [
  runArm('court_intact', prepare('court'), {}, 3000),
  runArm('court_noLaunchCourt', prepare('court'), { noLaunchCourt: true }, 3000),
  runArm('rivals_intact', prepare('rivals'), {}, 1500),
  runArm('rivals_noLaunchCourt', prepare('rivals'), { noLaunchCourt: true }, 1500),
  runArm('openFed_intact', prepare('openFed'), {}, 1500),
  runArm('openFed_noLaunchCourt', prepare('openFed'), { noLaunchCourt: true }, 1500),
]

const unseenSpecs = [
  [918273, 3.4, 0.21],
  [447109, 4.2, -0.34],
  [662351, 5.0, 0.47],
]
const unseenArms = []
for (const [seed, dist, yaw] of unseenSpecs) {
  unseenArms.push(runArm(`unseen_${seed}_intact`, makeUnseenCourtConfig(seed, dist, yaw), {}, 1500))
  unseenArms.push(runArm(`unseen_${seed}_noLaunchCourt`, makeUnseenCourtConfig(seed, dist, yaw), { noLaunchCourt: true }, 1500))
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  unitNote: 'launch_court.mjs sends raw signed contacts to engage (matching P[pc>engage] fed to release_bank.mjs) and divides pc/pip/pmp/launch by intact fullIn.',
  bridgeStats: launchCourtStats,
  determinismBitExact: true,
  liveReconnectVerified: true,
  orchardArms,
  controlArms,
  unseenArms,
}
const dest = process.argv[2] ?? 'results/audit/phase15cf_launch_court.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  orchardIntact: orchardArms[0],
  orchardOff: orchardArms[1],
  rivalsIntact: controlArms[2],
  openFedIntact: controlArms[4],
}, null, 2))
