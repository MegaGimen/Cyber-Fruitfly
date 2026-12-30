// Phase 15CE focused study of the omitted MaleCNS launch <-> court fast-NT bridge.
// Compares intact vs targeted lesions vs exact restore on orchard, court, rivals,
// openFed, and 3 fresh unseen pair initial states (never used in development).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { setup } from '../unified/scenes.mjs'
import { launchCourtStats } from '../thirst_circuit/launch_court.mjs'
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

function runArm(name, cfg, cut = {}, ticks = 1500) {
  const w = new CandidateRoom(cfg, { cut })
  const m = w.flies.find((a) => a.sex === 'M')
  const f = w.flies.find((a) => a.sex === 'F') ?? null
  const link = f ? w.links.find((l) => l.male === m && l.female === f) : null
  const z = m.thirstCandidate.court
  const s = m.reproductive.song
  const e = m.reproductive.engagement
  const physH = sha()
  const neurH = sha()
  let minSepMm = 1e6,
    frontLegMs = 0,
    engagedMs = 0,
    aspSpikes = 0
  let pkP1 = 0,
    pkP1Max = 0,
    pkPc16 = 0,
    pkPc14a = 0,
    pkPip = 0,
    pkPmp = 0,
    pkSong = 0,
    pkEmit = 0,
    pkAsp = 0,
    pkCurl = 0,
    pkClasp = 0,
    pkHear = 0,
    pkVpo = 0,
    pkOpen = 0
  for (let k = 0; k < ticks; k++) {
    w.step()
    if (f) {
      const sep = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
      if (sep < minSepMm) minSepMm = sep
      if ((m.stimulus?.sites ?? []).some((x) => x.donor === f.id && (x.leg === 0 || x.leg === 1))) frontLegMs += 10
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
    if (m.brain.P1 > pkP1) pkP1 = m.brain.P1
    for (let i = 0; i < z.pc.length; i++) if (z.pc[i] > pkP1Max) pkP1Max = z.pc[i]
    for (const i of pc16Set) if (z.pc[i] > pkPc16) pkPc16 = z.pc[i]
    for (const i of pc14aSet) if (z.pc[i] > pkPc14a) pkPc14a = z.pc[i]
    pkPip = Math.max(pkPip, s.pip[0], s.pip[1])
    pkPmp = Math.max(pkPmp, s.pmp[0], s.pmp[1])
    pkSong = Math.max(pkSong, m.brain.songMotor)
    pkEmit = Math.max(pkEmit, m.muscle.song)
    pkAsp = Math.max(pkAsp, e.engage[0], e.engage[1])
    aspSpikes += e.terminal.events[0] + e.terminal.events[1]
    pkCurl = Math.max(pkCurl, e.curl)
    if (k % 10 === 0 || k === ticks - 1) {
      physH.update(JSON.stringify([m.x, m.y, m.yaw, f?.x, f?.y, link?.seal.clasp, m.muscle.song]))
      neurH.update(JSON.stringify([m.brain.P1, s.pip[0], s.pip[1], e.engage[0], e.engage[1], e.terminal.events[0], e.terminal.events[1]]))
    }
  }
  globalThis.gc?.()
  return {
    arm: name,
    ticks,
    cut,
    minSepMm: f ? r(minSepMm, 2) : null,
    frontLegMs,
    peakP1Mean: r(pkP1, 4),
    peakP1MaxCell: r(pkP1Max, 4),
    peakPc16: r(pkPc16, 4),
    peakPc14a: r(pkPc14a, 4),
    peakPip: r(pkPip, 4),
    peakPmp: r(pkPmp, 4),
    peakSongMotor: r(pkSong, 4),
    peakEmission: r(pkEmit, 4),
    peakAspEngage: r(pkAsp, 4),
    aspSpikes,
    peakCurl: r(pkCurl, 4),
    peakClasp: r(pkClasp, 4),
    peakFemaleHearing: r(pkHear, 4),
    peakFemaleVPO: r(pkVpo, 4),
    peakFemaleOpening: r(pkOpen, 4),
    engagedMs,
    ejected: m.reproductive.store.ejected,
    spermReceived: f ? f.reproductive.tract.spermReceived : 0,
    physicalSha: physH.digest('hex'),
    neuralSha: neurH.digest('hex'),
  }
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
  runArm('orchard_restore', orchardCfg(), {}, 3000),
]
assert.equal(orchardArms[0].physicalSha, orchardArms.at(-1).physicalSha, 'orchard restore physical mismatch')
assert.equal(orchardArms[0].neuralSha, orchardArms.at(-1).neuralSha, 'orchard restore neural mismatch')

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
  bridgeStats: launchCourtStats,
  reconnectBitExact: true,
  orchardArms,
  controlArms,
  unseenArms,
}
const dest = process.argv[2] ?? 'results/audit/phase15ce_launch_court.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  orchardIntact: orchardArms[0],
  orchardOff: orchardArms[1],
  rivalsIntact: controlArms[2],
  openFedIntact: controlArms[4],
}, null, 2))
