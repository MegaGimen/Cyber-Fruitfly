// Diagnoses exact male/female courtship bottleneck comparing CandidateRoom
// (default, gradedASP) vs IntegratedRoom baseline on setup('orchard') for 30 s.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { IntegratedRoom } from '../integrated/room.mjs'
import { setup } from '../unified/scenes.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const mx = (x) => (x?.length ? Math.max(...x) : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

function runArm(name, Room, cut, ticks = 3000) {
  const w = new Room(setup('orchard'), { cut })
  const link = w.links[0]
  const { male: m, female: f, seal } = link
  let minSep = 1e6, frontLegMs = 0, engMs = 0
  let pP1 = 0, pP1Max = 0, pPip = 0, pSong = 0, pEmit = 0, pAsp = 0, pCurl = 0, pClasp = 0
  let pFemPC1 = 0, pFemVPO = 0, pFemOpen = 0
  for (let k = 0; k < ticks; k++) {
    w.step()
    const sep = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
    if (sep < minSep) minSep = sep
    const sites = (m.stimulus?.sites ?? []).filter((s) => s.donor === f.id)
    if (sites.some((s) => s.leg === 0 || s.leg === 1)) frontLegMs += 10
    if (m.brain.P1 > pP1) pP1 = m.brain.P1
    const tc = m.thirstCandidate?.court
    if (tc?.pc) pP1Max = Math.max(pP1Max, mx(tc.pc))
    if (m.brain.pip > pPip) pPip = m.brain.pip
    if (m.brain.songMotor > pSong) pSong = m.brain.songMotor
    if ((m.muscle?.song ?? 0) > pEmit) pEmit = m.muscle.song
    const eng = m.reproductive?.engagement
    if (eng?.engage) pAsp = Math.max(pAsp, mx(eng.engage))
    if ((eng?.curl ?? 0) > pCurl) pCurl = eng.curl
    if (seal.clasp > pClasp) pClasp = seal.clasp
    if (seal.engaged) engMs += 10
    if (f.brain?.banc) {
      pFemPC1 = Math.max(pFemPC1, avg(f.brain.banc.pC1))
      pFemVPO = Math.max(pFemVPO, avg(f.brain.banc.vpo))
      pFemOpen = Math.max(pFemOpen, f.brain.banc.aperture)
    } else {
      pFemVPO = Math.max(pFemVPO, f.brain.vpo ?? 0)
      pFemOpen = Math.max(pFemOpen, f.reproductive?.valve?.open ?? 0)
    }
  }
  globalThis.gc?.()
  return {
    arm: name,
    cut,
    minSepMm: r(minSep, 2),
    frontLegMs,
    peakP1Mean: r(pP1, 4),
    peakP1MaxCell: r(pP1Max, 4),
    peakPip: r(pPip, 4),
    peakSongMotor: r(pSong, 4),
    peakEmission: r(pEmit, 4),
    peakAspEngage: r(pAsp, 4),
    peakCurl: r(pCurl, 4),
    peakClasp: r(pClasp, 4),
    peakFemalePC1: r(pFemPC1, 3),
    peakFemaleVPO: r(pFemVPO, 3),
    peakFemaleOpening: r(pFemOpen, 3),
    engagedMs: engMs,
    ejected: m.reproductive.store.ejected,
    spermReceived: f.reproductive.tract.spermReceived,
    deposited: w.deposited,
  }
}

const arms = [
  runArm('CandidateRoom_default', CandidateRoom, {}),
  runArm('CandidateRoom_gradedASP', CandidateRoom, { gradedASP: true }),
  runArm('IntegratedRoom_baseline', IntegratedRoom, {}),
]

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  scene: 'orchard (30 s)',
  arms,
}
const dest = process.argv[2] ?? 'results/audit/phase15cd_court_bottleneck.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out, null, 2))
