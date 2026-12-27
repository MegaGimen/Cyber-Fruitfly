// Phase 12 autonomous reproduction & offspring lineage audit (HONEST segmented proof):
// 1. Live virgin pair (un-fertilized M + F in CandidateRoom(setup('orchard'))):
//    autonomous courtship (P1, songMotor) -> actual copulation lock (seal.engaged === true),
//    plus causal lesion control (cut.P1 blocks courtship/copulation lock).
// 2. Recorded autonomously deposited fertilized egg from results/unified/contact/life.json
//    (NOT manually emerged! Explicit provenance logged): developed through all 5 stages
//    (0->1->2->3->4->5) via unified/rear.mjs into a living CandidateRoom adult running the
//    SAME 816-node UnifiedLocalCircuit, verified for autonomous walking + bit-exact SHA-256
//    checkpoint save/restore.
// Note: Full continuous ~1 h live wall-time run from virgin pair -> ejaculation (1315 s) ->
//       egg deposition (3686 s) inside CandidateRoom is tracked separately as an open endpoint.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CandidateRoom, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { setup } from '../unified/scenes.mjs'
import { day, hour, develop } from '../unified/time.mjs'
import { daytime } from '../physiology/sleep.mjs'

function runVirginCourtshipTrial(cut = {}, steps = 600) {
  const w = new CandidateRoom(setup('orchard'), { cut })
  const m = w.flies.find((f) => f.sex === 'M')
  const f = w.flies.find((f) => f.sex === 'F')
  const link = w.links[0]
  let peakP1 = 0,
    peakSong = 0,
    lockedAtSec = null,
    lockTicks = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    if (m.brain.P1 > peakP1) peakP1 = m.brain.P1
    if (m.brain.songMotor > peakSong) peakSong = m.brain.songMotor
    if (link.seal.engaged) {
      lockTicks++
      if (lockedAtSec === null) lockedAtSec = +w.t.toFixed(3)
    }
  }
  return {
    initialBrood: 0,
    initialSperm: 0,
    peakP1: +peakP1.toFixed(5),
    peakSong: +peakSong.toFixed(5),
    lockedAtSec,
    lockTicks,
    engagedAtEnd: Boolean(link.seal.engaged),
    maleCircuitNodes: m.thirstCandidate?.circuit?.g?.n ?? 0,
    femaleCircuitNodes: f.thirstCandidate?.circuit?.g?.n ?? 0,
  }
}

function runOffspringEclosionAndCheckpoint() {
  const life = JSON.parse(readFileSync(new URL('../results/unified/contact/life.json', import.meta.url), 'utf8'))
  const rec = life.eggs[0]
  const factory = () => ({ w: new CandidateRoom({ ...setup('nursery'), seed: 340171, brood: [] }) })
  const w = factory().w
  w.brood.push(structuredClone(rec.egg))
  w.ms = Math.round(rec.at * 1000)
  const egg = w.brood[0]
  while (egg.stage < 5) {
    const dt = Math.min(hour, Math.max(0.001, Math.ceil((egg.span - egg.elapsed) * 1000) / 1000))
    w.ms += Math.round(dt * 1000)
    w.t = w.ms / 1000
    w.light = daytime(w.t)
    develop(w, dt)
  }
  const child = w.flies[0]
  const x0 = child.x,
    y0 = child.y
  for (let i = 0; i < 300; i++) w.step()
  const dist3s = Math.hypot(child.x - x0, child.y - y0)

  // Verify bit-exact SHA-256 checkpoint save/restore of the autonomously eclosed offspring
  const tag = 'lineage-offspring-v1'
  const hashOf = (room, n) => {
    const h = createHash('sha256')
    for (let i = 0; i < n; i++) {
      room.step()
      const a = room.flies[0]
      const c = a.thirstCandidate.circuit
      h.update(JSON.stringify([room.ms, a.x, a.y, a.z, a.yaw, a.e, a.thermal.water, c.dng100, c.gng458, c.mn9]))
    }
    return h.digest('hex').slice(0, 16)
  }
  const bytes = saveCandidate({ w }, tag)
  const restored = restoreCandidate(bytes, factory, tag).w
  const refHash = hashOf(w, 100)
  const resHash = hashOf(restored, 100)
  return {
    provenance: 'results/unified/contact/life.json egg[0] (autonomously deposited at t=3686.05 s; no manual emerge())',
    eggLaidAtSec: rec.at,
    transitions: egg.history,
    birthTimeSec: +w.t.toFixed(3),
    phaseErr: +Math.abs(child.sleep.phase - (w.t % day)).toFixed(9),
    offspringSex: child.sex,
    offspringCircuitNodes: child.thirstCandidate?.circuit?.g?.n ?? 0,
    matchesUnifiedNodeCount: child.thirstCandidate?.circuit?.g?.n === UNIFIED_G.n,
    dist3sMm: +dist3s.toFixed(4),
    alive: child.alive,
    ckptBytes: bytes.length,
    refHash,
    resHash,
    ckptBitExact: refHash === resHash,
  }
}

export function runReproductionLineage({ quiet = false } = {}) {
  const intact = runVirginCourtshipTrial({}, 600)
  const cutP1 = runVirginCourtshipTrial({ P1: true }, 600)
  const offspring = runOffspringEclosionAndCheckpoint()
  const checks = {
    virginPairUsesUnifiedCircuit:
      intact.maleCircuitNodes === UNIFIED_G.n && intact.femaleCircuitNodes === UNIFIED_G.n,
    intactCourtshipAndCopulationLock: intact.peakP1 > 0.1 && intact.lockedAtSec !== null && intact.lockTicks > 100,
    cutP1BlocksCourtshipAndLock: cutP1.peakP1 === 0 && cutP1.lockTicks === 0,
    offspringAutonomouslyEclosed: offspring.transitions.length === 5 && offspring.offspringCircuitNodes === UNIFIED_G.n,
    offspringWalksAutonomously: offspring.alive && offspring.dist3sMm > 5.0,
    offspringCheckpointBitExact: offspring.ckptBitExact,
  }
  const res = {
    virginCourtship: { intact, cutP1 },
    offspringEclosion: offspring,
    checks,
    allPassed: Object.values(checks).every(Boolean),
    honestGap:
      'Live continuous 1 h CandidateRoom run from virgin pair -> ejaculation (~1315 s) -> egg deposition (~3686 s) not yet executed in this version; offspring rearing uses the recorded autonomously deposited orchard egg.',
  }
  if (!quiet) {
    console.log('[reproduction_lineage] virginCourtship:', JSON.stringify(res.virginCourtship))
    console.log('[reproduction_lineage] offspringEclosion:', JSON.stringify(res.offspringEclosion))
    console.log('[reproduction_lineage] checks:', JSON.stringify(res.checks))
  }
  return res
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const outIdx = args.indexOf('--out')
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    gitDirty =
      execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
        encoding: 'utf8',
      }).trim().length > 0
  } catch {}
  const res = runReproductionLineage()
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(
      outPath,
      JSON.stringify({ gitHead, gitDirty, timestamp: new Date().toISOString(), ...res }, null, 2) + '\n',
    )
    console.log('WROTE:', outPath)
  }
  if (!res.allPassed) process.exitCode = 1
}
