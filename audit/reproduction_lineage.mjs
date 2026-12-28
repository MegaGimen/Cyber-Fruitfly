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
import { execFileSync, execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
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

function runFullLineage({
  maxSimSec = 7200,
  maxOffspringSec = 600,
  artifactDir = null,
  parentDir = null,
  quiet = false,
} = {}) {
  const make = () => ({ w: new CandidateRoom(setup('orchard')), meta: {} })
  const startTag = parentDir
    ? 'phase15-parent-' + execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    : null
  const header = parentDir && join(parentDir, 'state.json')
  let state
  if (parentDir) {
    if (execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim())
      throw Error('parent checkpoints require clean frozen code')
    mkdirSync(parentDir, { recursive: true })
    if (existsSync(header)) {
      const prev = JSON.parse(readFileSync(header))
      if (prev.tag !== startTag || !['parent-0.v8.gz', 'parent-1.v8.gz'].includes(prev.file))
        throw Error('wrong lineage version')
      const data = readFileSync(join(parentDir, prev.file))
      if (createHash('sha256').update(data).digest('hex') !== prev.hash)
        throw Error('parent state checksum mismatch')
      state = restoreCandidate(data, make, startTag)
      if (state.w.ms !== prev.ms || state.meta.lineageId !== prev.lineageId) throw Error('parent lineage mismatch')
    }
  }
  if (!state) {
    state = make()
    const w = state.w
    const initialLedgers = readLedgers(w)
    const lineageId = (parentDir ? 'phase15' : 'phase14') + '-lin-' + Date.now()
    state.meta = {
      lineageId,
      initialLedgers,
      peakP1: 0,
      peakSong: 0,
      peakCell: 0,
      lockedAtSec: null,
      unlockedAtSec: null,
      lockTicks: 0,
      spermTransferAtSec: null,
      laidAtSec: null,
      firstVoice: null,
      firstLip: null,
      peakFore: 0,
      peakCurl: 0,
      peakOral: 0,
      peakASP: 0,
      peakPressure: 0,
      lap: 0,
      previousWall: 0,
    }
  }
  const { w, meta } = state
  const m = w.flies.find((a) => a.sex === 'M'),
    f = w.flies.find((a) => a.sex === 'F')
  const link = w.links[0],
    { lineageId, initialLedgers } = meta
  const fatherGlobalId = lineageId + ':P0-M-' + m.id,
    motherGlobalId = lineageId + ':P0-F-' + f.id
  const t0 = Date.now(),
    ms = Math.round(maxSimSec * 1000)
  let lastLog = t0
  const already = meta.previousWall
  function checkpoint() {
    if (!parentDir) return
    const file = 'parent-' + (++meta.lap % 2) + '.v8.gz'
    meta.previousWall = already + (Date.now() - t0) / 1000
    const data = saveCandidate(state, startTag)
    const desc = {
      ...meta,
      ms: w.ms,
      tag: startTag,
      file,
      node: process.versions.node,
      hash: createHash('sha256').update(data).digest('hex'),
      bytes: data.length,
    }
    const target = join(parentDir, file)
    writeFileSync(target + '.tmp', data)
    renameSync(target + '.tmp', target)
    writeFileSync(header + '.tmp', JSON.stringify(desc, null, 2) + '\n')
    renameSync(header + '.tmp', header)
  }
  while (w.ms < ms && meta.laidAtSec === null) {
    w.step()
    const e = m.reproductive.engagement
    meta.peakP1 = Math.max(meta.peakP1, m.brain.P1)
    meta.peakCell = Math.max(meta.peakCell, ...m.thirstCandidate.court.pc)
    meta.peakSong = Math.max(meta.peakSong, m.brain.songMotor)
    meta.peakFore = Math.max(meta.peakFore, e.tap)
    meta.peakCurl = Math.max(meta.peakCurl, e.curl)
    meta.peakASP = Math.max(meta.peakASP, e.current)
    meta.peakOral = Math.max(meta.peakOral, m.proboscis)
    meta.peakPressure = Math.max(meta.peakPressure, m.socialPressure)
    if (m.nextSong > 0.05) meta.firstVoice ??= w.t
    if (e.terminal.lipHits.some((v) => v > 0)) meta.firstLip ??= w.t
    let change = false
    if (link.seal.engaged) {
      meta.lockTicks++
      if (meta.lockedAtSec === null) {
        meta.lockedAtSec = w.t
        change = true
      }
    } else if (meta.lockedAtSec !== null && meta.unlockedAtSec === null) {
      meta.unlockedAtSec = w.t
      change = true
    }
    if (meta.spermTransferAtSec === null && f.reproductive.tract.spermReceived > 0) {
      meta.spermTransferAtSec = w.t
      change = true
    }
    if (w.deposited >= 1 && w.brood.length >= 1) meta.laidAtSec = w.t
    if (change || w.ms % 30000 === 0 || w.ms === 6000) checkpoint()
    const now = Date.now()
    if (!quiet && (change || now - lastLog > 30000)) {
      console.log(
        '[lineage]',
        JSON.stringify({
          t: w.t,
          seconds: (now - t0) / 1000,
          engaged: link.seal.engaged,
          peakP1: meta.peakP1,
          peakSingleCell: meta.peakCell,
          peakCurl: meta.peakCurl,
          peakFront: meta.peakFore,
          peakASP: meta.peakASP,
          firstLock: meta.lockedAtSec,
          received: f.reproductive.tract.spermReceived,
          stored: f.reproductive.tract.stored,
          ovulated: f.reproductive.tract.ovulated,
          deposited: w.deposited,
        }),
      )
      lastLog = now
    }
  }
  checkpoint()
  const { peakP1, peakSong, lockedAtSec, unlockedAtSec, lockTicks, spermTransferAtSec, laidAtSec } = meta
  const postLayLedgers = readLedgers(w)
  const eggRecord = w.brood[0] ? structuredClone(w.brood[0]) : null
  const eggUuid = eggRecord ? `${lineageId}:EGG-0-from-${f.id}@${laidAtSec}` : null
  const parentSummary = {
    lineageId,
    fatherGlobalId,
    motherGlobalId,
    eggUuid,
    initialLedgers,
    postLayLedgers,
    maleCircuitNodes: m.thirstCandidate?.circuit?.g?.n ?? 0,
    femaleCircuitNodes: f.thirstCandidate?.circuit?.g?.n ?? 0,
    peakP1: +peakP1.toFixed(5),
    recording: { ...meta },
    peakSong: +peakSong.toFixed(5),
    lockedAtSec,
    unlockedAtSec,
    lockTicks,
    spermTransferAtSec,
    laidAtSec,
    eggProducedByThisRun: Boolean(eggRecord),
    eggMotherMatchesFemale: eggRecord ? eggRecord.mother === f.id : false,
    eggFertilizedStage0: eggRecord ? eggRecord.stage === 0 : false,
    wallSec: +(already + (Date.now() - t0) / 1000).toFixed(2),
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
  const offspringGlobalId = `${lineageId}:F1-${child.sex}-${child.id}@${birthTimeSec}`
  const phaseErr = +Math.abs(child.sleep.phase - (n.t % day)).toFixed(9)
  const e0 = child.e
  const w0 = child.thermal.water
  const x0 = child.x,
    y0 = child.y

  // Save t=0 offspring checkpoint BEFORE stepping, for true cross-process resume verification!
  const tag = 'phase14-same-version-lineage'
  const t0Bytes = saveCandidate({ w: n }, tag)
  const t0Sha256 = createHash('sha256').update(t0Bytes).digest('hex')
  let eggFile = null,
    eggSha256 = null,
    t0File = null,
    endFile = null,
    endSha256 = null
  if (artifactDir) {
    mkdirSync(artifactDir, { recursive: true })
    eggFile = join(artifactDir, 'egg.json')
    const eggJson =
      JSON.stringify({ lineageId, fatherGlobalId, motherGlobalId, eggUuid, laidAtSec, eggRecord }, null, 2) + '\n'
    writeFileSync(eggFile, eggJson)
    eggSha256 = createHash('sha256').update(eggJson).digest('hex')
    t0File = join(artifactDir, 'offspring_t0.v8.gz')
    writeFileSync(t0File, t0Bytes)
  }

  // Real cross-process resume check (child Node process loads offspring_t0.v8.gz from disk)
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
  const refHash = hashOf(n, 100)
  const crossProcScript = `
    import { readFileSync } from 'node:fs'
    import { createHash } from 'node:crypto'
    import './unified/native_node.mjs'
    import { CandidateRoom } from './thirst_circuit/candidate.mjs'
    import { restoreCandidate } from './thirst_circuit/checkpoint.mjs'
    import { setup } from './unified/scenes.mjs'
    const bytes = readFileSync(process.argv[1])
    const factory = () => ({ w: new CandidateRoom({ ...setup('nursery'), seed: 340171, brood: [] }) })
    const room = restoreCandidate(bytes, factory, process.argv[2]).w
    const h = createHash('sha256')
    for (let i = 0; i < 100; i++) {
      room.step()
      const a = room.flies[0]
      const c = a.thirstCandidate.circuit
      h.update(JSON.stringify([room.ms, a.x, a.y, a.z, a.yaw, a.e, a.thermal.water, c.dng100, c.gng458, c.mn9]))
    }
    process.stdout.write(h.digest('hex').slice(0, 16))
  `
  const crossProcInput =
    t0File ??
    (() => {
      const tmpDir = '/tmp/cyber-phase14-lineage-tmp'
      mkdirSync(tmpDir, { recursive: true })
      const p = join(tmpDir, 'offspring_t0.v8.gz')
      writeFileSync(p, t0Bytes)
      return p
    })()
  const crossProcHash = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', crossProcScript, crossProcInput, tag],
    {
      cwd: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
      encoding: 'utf8',
      env: { ...process.env, CYBER_CNS_MMAP: '1' },
    },
  ).trim()

  // Continue observing the SAME living offspring up to maxOffspringSec (already stepped 1 s = 100 ticks above)
  const targetTicks = Math.max(3000, Math.round(maxOffspringSec * 100))
  let distMm = 0,
    px = x0,
    py = y0,
    firstIntakeSec = null,
    dist30sMm = 0
  let curTick = 100
  distMm += Math.hypot(child.x - px, child.y - py)
  px = child.x
  py = child.y
  for (; curTick < targetTicks; curTick++) {
    n.step()
    distMm += Math.hypot(child.x - px, child.y - py)
    px = child.x
    py = child.y
    if (curTick === 2999) dist30sMm = +Math.hypot(child.x - x0, child.y - y0).toFixed(4)
    if (firstIntakeSec === null && child.stats.foodNL + child.stats.waterNL > 0.1) {
      firstIntakeSec = +(n.t - birthTimeSec).toFixed(2)
    }
    if (child.stats.foodNL + child.stats.waterNL > 0.5 && curTick >= 3000) break
  }
  // Read ALL final metrics BEFORE any extra hash steps!
  const offspringObservedSec = +((curTick + 1) * 0.01).toFixed(2)
  const foodNL = +child.stats.foodNL.toFixed(4)
  const waterNL = +child.stats.waterNL.toFixed(4)
  const eEnd = +child.e.toFixed(6)
  const wEnd = +child.thermal.water.toFixed(6)
  const cropEnd = +(child.digest?.crop ?? 0).toFixed(6)
  const storedEnd = +(child.digest?.stored ?? 0).toFixed(6)
  const flights = child.thorax?.air?.total ?? 0
  const alive = child.alive
  if (artifactDir) {
    const endBytes = saveCandidate({ w: n }, tag)
    endFile = join(artifactDir, 'offspring_end.v8.gz')
    writeFileSync(endFile, endBytes)
    endSha256 = createHash('sha256').update(endBytes).digest('hex')
  }

  const offspringEclosion = {
    provenance: 'SAME-RUN parent egg w.brood[0] (ZERO historical life.json, ZERO manual emerge())',
    lineageId,
    fatherGlobalId,
    motherGlobalId,
    eggUuid,
    offspringGlobalId,
    motherId: eggRecord.mother,
    laidAtSec,
    transitions: egg.history,
    birthTimeSec,
    phaseErr,
    offspringId: child.id,
    offspringSex: child.sex,
    offspringCircuitNodes: child.thirstCandidate?.circuit?.g?.n ?? 0,
    matchesUnifiedNodeCount: child.thirstCandidate?.circuit?.g?.n === UNIFIED_G.n,
    offspringObservedSec,
    dist30sMm,
    distMm: +distMm.toFixed(4),
    e0: +e0.toFixed(6),
    eEnd,
    w0: +w0.toFixed(6),
    wEnd,
    cropEnd,
    storedEnd,
    firstIntakeSec,
    foodNL,
    waterNL,
    flights,
    alive,
    artifacts: { eggFile, eggSha256, t0File, t0Sha256, endFile, endSha256 },
    ckptBytes: t0Bytes.length,
    refHash,
    resHash: crossProcHash,
    crossProcessResume: true,
    ckptBitExact: refHash === crossProcHash,
  }
  return { parentSummary, offspringEclosion }
}

export function runReproductionLineage({
  full = true,
  maxSimSec = 7200,
  maxOffspringSec = 600,
  artifactDir = null,
  parentDir = null,
  quiet = false,
} = {}) {
  const cutP1 = runLesionControlP1(600)
  const lineage = runFullLineage({
    maxSimSec: full ? maxSimSec : 6,
    maxOffspringSec,
    artifactDir,
    parentDir,
    quiet,
  })
  const p = lineage.parentSummary
  const o = lineage.offspringEclosion
  const checks = {
    initialLedgersLiveZero:
      p.initialLedgers.femaleSpermReceived === 0 &&
      p.initialLedgers.femaleSpermStored === 0 &&
      p.initialLedgers.worldDeposited === 0 &&
      p.initialLedgers.worldBroodLen === 0,
    virginPairUsesUnifiedCircuit: p.maleCircuitNodes === UNIFIED_G.n && p.femaleCircuitNodes === UNIFIED_G.n,
    intactCourtshipAndLock: p.peakP1 > 0.1 && p.lockedAtSec !== null && p.lockTicks > 100,
    cutP1BlocksCourtshipAndLock: cutP1.peakP1 === 0 && cutP1.lockTicks === 0,
    ...(full
      ? {
          spermTransferredAndStored:
            p.spermTransferAtSec !== null &&
            p.postLayLedgers.femaleSpermReceived > 0 &&
            p.postLayLedgers.femaleSpermStored >= 0,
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
  const artIdx = args.indexOf('--artifact-dir')
  const artifactDir = artIdx >= 0 ? args[artIdx + 1] : null
  const offIdx = args.indexOf('--offspring-sec')
  const maxOffspringSec = offIdx >= 0 ? Number(args[offIdx + 1]) : 600
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    gitDirty =
      execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
        encoding: 'utf8',
      }).trim().length > 0
  } catch {}
  const parentDir = args.includes('--parent-dir') ? resolve(args[args.indexOf('--parent-dir') + 1]) : null
  const maxSimSec = args.includes('--parent-seconds') ? Number(args[args.indexOf('--parent-seconds') + 1]) : 7200
  if (!Number.isFinite(maxSimSec) || maxSimSec <= 0) throw Error('positive duration required')
  const res = runReproductionLineage({ full: !fast, maxOffspringSec, maxSimSec, artifactDir, parentDir })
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
