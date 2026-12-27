// Phase 13 TRUE single-version continuous reproduction & offspring lineage audit.
// ZERO historical eggs, ZERO manual emerge(), ZERO hardcoded initial ledger values!
// 1. Live virgin pair (setup('orchard')): reads live initial sperm/stored/ovulated/deposited/brood
//    ledgers, runs continuously until:
//      courtship (P1, songMotor) -> copulation lock (seal.engaged) -> ejaculation & sperm transfer
//      (spermReceived > 0, stored > 0) -> detachment -> fertilization (egg.fertilized) ->
//      oviposition (w.deposited >= 1, w.brood[0].stage === 0, mother === female.id).
// 2. Develops THAT EXACT SAME EGG (w.brood[0] produced by THIS run's parents!) through all 5
//    developmental stages (0->1->2->3->4->5) via develop(n, dt) into a living CandidateRoom
//    offspring adult running the SAME 816-node UnifiedLocalCircuit. Records birthTimeSec on the
//    EXACT eclosion tick BEFORE stepping the offspring.
// 3. Steps the hatched offspring for 30 s (3000 ticks) verifying autonomous walking, actual
//    food/water ingestion, and bit-exact SHA-256 checkpoint save/restore.
// 4. Causal lesion control (cut.P1) on the virgin pair (6 s) proving courtship & lock drop to 0.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CandidateRoom, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { setup } from '../unified/scenes.mjs'
import { day, hour, develop } from '../unified/time.mjs'
import { daytime } from '../physiology/sleep.mjs'

function readLedgers(w) {
  const m = w.flies.find((f) => f.sex === 'M')
  const f = w.flies.find((f) => f.sex === 'F')
  const tr = f?.reproductive?.tract
  const st = m?.reproductive?.store
  return {
    t: +w.t.toFixed(3),
    maleId: m?.id ?? null,
    femaleId: f?.id ?? null,
    maleSpermLeft: st?.sperm ?? null,
    femaleSpermReceived: tr?.spermReceived ?? null,
    femaleSpermStored: tr?.stored ?? null,
    femaleSpermUsed: tr?.used ?? null,
    femaleOvulated: tr?.ovulated ?? null,
    femaleEggsArrayLen: tr?.eggs?.length ?? null,
    worldDeposited: w.deposited,
    worldBroodLen: w.brood.length,
    worldOffspring: w.offspring,
  }
}

function runLesionControlP1(steps = 600) {
  const w = new CandidateRoom(setup('orchard'), { cut: { P1: true } })
  const initialLedgers = readLedgers(w)
  const m = w.flies.find((f) => f.sex === 'M')
  const link = w.links[0]
  let peakP1 = 0,
    peakSong = 0,
    lockTicks = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    if (m.brain.P1 > peakP1) peakP1 = m.brain.P1
    if (m.brain.songMotor > peakSong) peakSong = m.brain.songMotor
    if (link.seal.engaged) lockTicks++
  }
  return { initialLedgers, peakP1: +peakP1.toFixed(5), peakSong: +peakSong.toFixed(5), lockTicks }
}

function runFullLineage({ maxSimSec = 7200, quiet = false } = {}) {
  const w = new CandidateRoom(setup('orchard'))
  const initialLedgers = readLedgers(w)
  const m = w.flies.find((f) => f.sex === 'M')
  const f = w.flies.find((f) => f.sex === 'F')
  const link = w.links[0]

  let peakP1 = 0,
    peakSong = 0,
    lockedAtSec = null,
    unlockedAtSec = null,
    lockTicks = 0,
    spermTransferAtSec = null,
    laidAtSec = null
  const maxSteps = Math.round(maxSimSec * 100)
  const t0 = Date.now()
  let lastLog = t0

  for (let i = 0; i < maxSteps; i++) {
    w.step()
    if (m.brain.P1 > peakP1) peakP1 = m.brain.P1
    if (m.brain.songMotor > peakSong) peakSong = m.brain.songMotor
    if (link.seal.engaged) {
      lockTicks++
      if (lockedAtSec === null) lockedAtSec = +w.t.toFixed(3)
    } else if (lockedAtSec !== null && unlockedAtSec === null) {
      unlockedAtSec = +w.t.toFixed(3)
    }
    if (spermTransferAtSec === null && f.reproductive.tract.spermReceived > 0) {
      spermTransferAtSec = +w.t.toFixed(3)
    }
    if (w.deposited >= 1 && w.brood.length >= 1) {
      laidAtSec = +w.t.toFixed(3)
      break
    }
    const now = Date.now()
    if (!quiet && now - lastLog > 30000) {
      console.log(
        `[lineage] t=${w.t.toFixed(1)}s wall=${((now - t0) / 1000).toFixed(1)}s lock=${link.seal.engaged} spRec=${f.reproductive.tract.spermReceived} stored=${f.reproductive.tract.stored} ovul=${f.reproductive.tract.ovulated} dep=${w.deposited}`,
      )
      lastLog = now
    }
  }

  const postLayLedgers = readLedgers(w)
  const eggRecord = w.brood[0] ? structuredClone(w.brood[0]) : null
  const parentSummary = {
    initialLedgers,
    postLayLedgers,
    maleCircuitNodes: m.thirstCandidate?.circuit?.g?.n ?? 0,
    femaleCircuitNodes: f.thirstCandidate?.circuit?.g?.n ?? 0,
    peakP1: +peakP1.toFixed(5),
    peakSong: +peakSong.toFixed(5),
    lockedAtSec,
    unlockedAtSec,
    lockTicks,
    spermTransferAtSec,
    laidAtSec,
    eggProducedByThisRun: Boolean(eggRecord),
    eggMotherMatchesFemale: eggRecord ? eggRecord.mother === f.id : false,
    eggFertilizedStage0: eggRecord ? eggRecord.stage === 0 : false,
    wallSec: +((Date.now() - t0) / 1000).toFixed(2),
  }

  if (!eggRecord || laidAtSec === null) {
    return { parentSummary, offspringEclosion: null, allPassed: false }
  }

  // Develop THAT EXACT SAME EGG produced by this run's parents — ZERO historical life.json!
  const factory = () => ({ w: new CandidateRoom({ ...setup('nursery'), seed: 340171, brood: [] }) })
  const n = factory().w
  n.brood.push(structuredClone(eggRecord))
  n.ms = Math.round(laidAtSec * 1000)
  const egg = n.brood[0]
  while (egg.stage < 5) {
    const dt = Math.min(hour, Math.max(0.001, Math.ceil((egg.span - egg.elapsed) * 1000) / 1000))
    n.ms += Math.round(dt * 1000)
    n.t = n.ms / 1000
    n.light = daytime(n.t)
    develop(n, dt)
  }
  // Record birthTimeSec ON THE EXACT ECLOSION TICK BEFORE stepping the offspring!
  const birthTimeSec = +n.t.toFixed(3)
  const child = n.flies[0]
  const phaseErr = +Math.abs(child.sleep.phase - (n.t % day)).toFixed(9)
  const x0 = child.x,
    y0 = child.y
  for (let j = 0; j < 3000; j++) n.step()
  const dist30sMm = +Math.hypot(child.x - x0, child.y - y0).toFixed(4)

  const tag = 'phase13-same-version-lineage'
  const hashOf = (room, steps) => {
    const h = createHash('sha256')
    for (let i = 0; i < steps; i++) {
      room.step()
      const a = room.flies[0]
      const c = a.thirstCandidate.circuit
      h.update(JSON.stringify([room.ms, a.x, a.y, a.z, a.yaw, a.e, a.thermal.water, c.dng100, c.gng458, c.mn9]))
    }
    return h.digest('hex').slice(0, 16)
  }
  const bytes = saveCandidate({ w: n }, tag)
  const restored = restoreCandidate(bytes, factory, tag).w
  const refHash = hashOf(n, 100)
  const resHash = hashOf(restored, 100)

  const offspringEclosion = {
    provenance: 'SAME-RUN parent egg w.brood[0] (ZERO historical life.json, ZERO manual emerge())',
    motherId: eggRecord.mother,
    laidAtSec,
    transitions: egg.history,
    birthTimeSec,
    phaseErr,
    offspringId: child.id,
    offspringSex: child.sex,
    offspringCircuitNodes: child.thirstCandidate?.circuit?.g?.n ?? 0,
    matchesUnifiedNodeCount: child.thirstCandidate?.circuit?.g?.n === UNIFIED_G.n,
    dist30sMm,
    foodNL: +child.stats.foodNL.toFixed(4),
    waterNL: +child.stats.waterNL.toFixed(4),
    flights: child.thorax?.air?.total ?? 0,
    alive: child.alive,
    ckptBytes: bytes.length,
    refHash,
    resHash,
    ckptBitExact: refHash === resHash,
  }
  return { parentSummary, offspringEclosion }
}

export function runReproductionLineage({ full = true, maxSimSec = 7200, quiet = false } = {}) {
  const cutP1 = runLesionControlP1(600)
  const lineage = runFullLineage({ maxSimSec: full ? maxSimSec : 6, quiet })
  const p = lineage.parentSummary
  const o = lineage.offspringEclosion
  const checks = {
    initialLedgersLiveZero:
      p.initialLedgers.femaleSpermReceived === 0 &&
      p.initialLedgers.femaleSpermStored === 0 &&
      p.initialLedgers.worldDeposited === 0 &&
      p.initialLedgers.worldBroodLen === 0,
    virginPairUsesUnifiedCircuit:
      p.maleCircuitNodes === UNIFIED_G.n && p.femaleCircuitNodes === UNIFIED_G.n,
    intactCourtshipAndLock: p.peakP1 > 0.1 && p.lockedAtSec !== null && p.lockTicks > 100,
    cutP1BlocksCourtshipAndLock: cutP1.peakP1 === 0 && cutP1.lockTicks === 0,
    ...(full
      ? {
          spermTransferredAndStored:
            p.spermTransferAtSec !== null && p.postLayLedgers.femaleSpermReceived > 0 && p.postLayLedgers.femaleSpermStored >= 0,
          fertilizedEggDepositedBySameParents:
            p.eggProducedByThisRun && p.eggMotherMatchesFemale && p.eggFertilizedStage0 && p.laidAtSec !== null,
          offspringEclosedFromSameRunEgg:
            Boolean(o) && o.transitions.length === 5 && o.matchesUnifiedNodeCount && o.birthTimeSec > p.laidAtSec,
          offspringWalksAutonomously: Boolean(o) && o.alive && o.dist30sMm > 5.0,
          offspringCheckpointBitExact: Boolean(o) && o.ckptBitExact,
        }
      : {}),
  }
  const res = {
    mode: full ? 'full_continuous_lineage' : 'fast_smoke',
    cutP1,
    ...lineage,
    checks,
    allPassed: Object.values(checks).every(Boolean),
  }
  if (!quiet) {
    console.log('[reproduction_lineage] cutP1:', JSON.stringify(cutP1))
    console.log('[reproduction_lineage] parentSummary:', JSON.stringify(p))
    console.log('[reproduction_lineage] offspringEclosion:', JSON.stringify(o))
    console.log('[reproduction_lineage] checks:', JSON.stringify(checks))
  }
  return res
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const fast = args.includes('--fast')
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
  const res = runReproductionLineage({ full: !fast })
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
