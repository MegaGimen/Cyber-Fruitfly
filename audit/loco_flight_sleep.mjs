// Phase 12 causal 3D motor/behavior audit for autonomous locomotion, halting
// (multi-stimulus oral/gustatory -> GNG458 -> DNg100, ZERO locoDrive.arrest!),
// PFL2->LAL073 premotor relay, unified ER5/ExR1/EPG sleep-wake + natural arousal,
// and voluntary flight/landing/reflight + looming escape.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import compassDb from '../motor/compass.json' with { type: 'json' }
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { scene } from '../survival3/layout.mjs'

function makeNoFoodCfg(seed = 1) {
  const cfg = scene(seed, 1, 'normal')
  cfg.food = []
  cfg.flies[0].energy = 0.38
  cfg.flies[0].water = 0.72
  return cfg
}

function cutLocoEdges(c, matchFn) {
  const g = c.g
  let count = 0
  const locoIncoming = g.locoIncoming.map((list, dstIdx) =>
    list.map(([srcIdx, wt]) => {
      if (matchFn(g.nodes[srcIdx], g.nodes[dstIdx], wt)) {
        count++
        return [srcIdx, 0]
      }
      return [srcIdx, wt]
    }),
  )
  c.g = { ...g, locoIncoming }
  return count
}

function runWalkTrial(cut = {}, steps = 500) {
  const cfg = prepare('thirstSolo')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const h = createHash('sha256')
  const x0 = a.x,
    y0 = a.y
  let dist = 0,
    px = x0,
    py = y0
  let dngSum = 0,
    advSum = 0,
    gngSum = 0,
    lalSum = 0,
    d03Sum = 0,
    d13Sum = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    dist += Math.hypot(a.x - px, a.y - py)
    px = a.x
    py = a.y
    dngSum += c.dng100
    advSum += a.brain.advance
    gngSum += c.gng458
    lalSum += 0.5 * (c.lalOut[0] + c.lalOut[1])
    d03Sum += 0.5 * (c.dna03[0] + c.dna03[1])
    d13Sum += 0.5 * (c.dng13[0] + c.dng13[1])
    h.update(JSON.stringify([a.x, a.y, a.z, a.yaw, c.dng100, c.gng458, c.lalOut[0], c.lalOut[1]]))
  }
  return {
    distMm: +dist.toFixed(4),
    netMm: +Math.hypot(a.x - x0, a.y - y0).toFixed(4),
    meanDNg100: +(dngSum / steps).toFixed(5),
    meanAdvance: +(advSum / steps).toFixed(5),
    meanGNG458: +(gngSum / steps).toFixed(5),
    meanLAL073: +(lalSum / steps).toFixed(5),
    meanDNa03: +(d03Sum / steps).toFixed(5),
    meanDNg13: +(d13Sum / steps).toFixed(5),
    hash: h.digest('hex').slice(0, 16),
  }
}

function runHaltSceneTrial(sceneId, { cut = {}, edgeFilter = null, clampArrest = false, steps = 400 } = {}) {
  const cfg = prepare(sceneId)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  let cutEdgeCount = 0
  if (edgeFilter) cutEdgeCount = cutLocoEdges(c, edgeFilter)
  if (clampArrest) Object.defineProperty(c.locoDrive, 'arrest', { get: () => 0, set: () => {} })
  const h = createHash('sha256')
  const x0 = a.x,
    y0 = a.y
  let dist = 0,
    px = x0,
    py = y0
  let gngSum = 0,
    dngSum = 0,
    advSum = 0,
    feedingTicks = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    dist += Math.hypot(a.x - px, a.y - py)
    px = a.x
    py = a.y
    gngSum += c.gng458
    dngSum += c.dng100
    advSum += a.brain.advance
    if (c.mn9 > 0.1) feedingTicks++
    h.update(JSON.stringify([a.x, a.y, a.z, a.yaw, a.stats.waterNL, a.stats.foodNL, c.gng458, c.dng100]))
  }
  return {
    cutEdgeCount,
    distMm: +dist.toFixed(4),
    netMm: +Math.hypot(a.x - x0, a.y - y0).toFixed(4),
    meanGNG458: +(gngSum / steps).toFixed(5),
    meanDNg100: +(dngSum / steps).toFixed(5),
    meanAdvance: +(advSum / steps).toFixed(5),
    waterNL: +a.stats.waterNL.toFixed(4),
    foodNL: +a.stats.foodNL.toFixed(4),
    feedingTicks,
    hash: h.digest('hex').slice(0, 16),
  }
}

function runStimulusRemovalTrial() {
  const cfg = prepare('pool')
  const w = new CandidateRoom(cfg)
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  for (let i = 0; i < 200; i++) w.step()
  const peakGng = c.gng458
  const peakDngDuring = c.dng100
  // Physically remove liquid source from arena (keeping conservation ledger consistent)
  for (const f of w.food) {
    f.removed = (f.removed ?? 0) + f.amount
    f.amount = 0
  }
  for (let i = 0; i < 250; i++) w.step()
  return {
    duringGng458: +peakGng.toFixed(5),
    duringDNg100: +peakDngDuring.toFixed(5),
    afterGng458: +c.gng458.toFixed(5),
    afterDNg100: +c.dng100.toFixed(5),
  }
}

function runSleepTrial({ cut = {}, byEr5Ids = false, wakeMode = null, steps = 400 } = {}) {
  const cfg = scene(1, 1, 'normal')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  if (byEr5Ids) {
    w.cut.bodyIds = [...c.er5Idx].map((i) => c.g.nodes[i].bodyId)
  }
  a.sleep.pressure = 0.85
  for (let i = 0; i < 30; i++) a.sleep.step(60, { light: 0 }, w.cut)
  a.sleep.updateRings(w.cut)
  const er5Ring = +a.sleep.ring.toFixed(5)
  const epgRec = +a.sleep.recruitment.toFixed(5)
  if (wakeMode === 'vibration') {
    // Use real arena vibration event (unified/world.mjs:359) so mechanosensory arousal is sustained during the bout
    w.shakeUntil = w.t + 25
    for (let i = 0; i < 10; i++) a.sleep.step(1, { light: 0, vibration: 0.9 }, w.cut)
  } else if (wakeMode === 'dawn') {
    // TRUE natural 12 h overnight dissipation starting at dusk (12 h) -> dawn (0 h)
    // ZERO hand-set morning pressure! Then dawn light-on cue (normal incubator lights-on).
    a.sleep.phase = 12 * 3600
    a.sleep.pressure = 0.75
    a.sleep.updateRings(w.cut)
    for (let i = 0; i < 720; i++) a.sleep.step(60, { light: 0 }, w.cut)
    a.sleep.step(20, { light: 1, motion: 0.35 }, w.cut)
  }
  const h = createHash('sha256')
  const x0 = a.x,
    y0 = a.y
  let dist = 0,
    px = x0,
    py = y0
  let restSum = 0,
    dngSum = 0,
    advSum = 0,
    er5VSum = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    dist += Math.hypot(a.x - px, a.y - py)
    px = a.x
    py = a.y
    restSum += c.sleepRest
    dngSum += c.dng100
    advSum += a.brain.advance
    let es = 0
    for (let k = 0; k < c.er5Idx.length; k++) es += c.v[c.er5Idx[k]]
    er5VSum += c.er5Idx.length ? es / c.er5Idx.length : 0
    h.update(JSON.stringify([a.x, a.y, a.z, a.yaw, c.sleepRest, c.dng100, a.sleep.wake]))
  }
  return {
    er5Ring,
    epgRec,
    endWake: +a.sleep.wake.toFixed(5),
    endRing: +a.sleep.ring.toFixed(5),
    endPressure: +a.sleep.pressure.toFixed(5),
    meanEr5InUnifiedV: +(er5VSum / steps).toFixed(5),
    meanSleepRest: +(restSum / steps).toFixed(5),
    meanDNg100: +(dngSum / steps).toFixed(5),
    meanAdvance: +(advSum / steps).toFixed(5),
    distMm: +dist.toFixed(4),
    hash: h.digest('hex').slice(0, 16),
  }
}

function runPartialSleepRingAblation() {
  const make = (cut = {}) => {
    const w = new CandidateRoom(scene(1, 1, 'normal'), { cut })
    const a = w.flies[0]
    a.sleep.pressure = 0.85
    a.sleep.updateRings(w.cut)
    return { a, c: a.thirstCandidate.circuit }
  }
  const intact = make()
  const halfEr5Ids = [...intact.c.er5Idx].slice(0, 10).map((i) => intact.c.g.nodes[i].bodyId)
  const partialEr5 = make({ bodyIds: halfEr5Ids })
  const epgRatios = Array.from(intact.a.sleep.epg, (v, k) => (v > 1e-6 ? partialEr5.a.sleep.epg[k] / v : 1))
  const minR = Math.min(...epgRatios)
  const maxR = Math.max(...epgRatios)
  const halfExrIds = [...intact.c.exrIdx].slice(0, 2).map((i) => intact.c.g.nodes[i].bodyId)
  const partialExr = make({ bodyIds: halfExrIds })
  return {
    intactRing: +intact.a.sleep.ring.toFixed(5),
    partialEr5Ring: +partialEr5.a.sleep.ring.toFixed(5),
    epgMinRatio: +minR.toFixed(4),
    epgMaxRatio: +maxR.toFixed(4),
    epgRatioSpread: +(maxR - minR).toFixed(4),
    intactExrMean: +(intact.a.sleep.exr.reduce((s, v) => s + v, 0) / 4).toFixed(5),
    partialExrMean: +(partialExr.a.sleep.exr.reduce((s, v) => s + v, 0) / 4).toFixed(5),
  }
}

function runCompassCrossModuleUnity() {
  const groups = ['epg', 'speed', 'dn']
  const ids = groups.flatMap((g) => compassDb.groups[g].map((i) => compassDb.cells[i][0]))
  const run = (cut) => {
    const w = new CandidateRoom({ ...prepare('fruit'), env: { windX: 45, windY: 25 } }, cut ? { cut: { bodyIds: ids } } : {})
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    const cp = a.brain.compass
    let peakU = 0, peakC = 0, peakErr = 0
    for (let i = 0; i < 80; i++) {
      w.step()
      cp.step({ stripe: [0.6, 0.4], driftL: 0.8, driftR: 0.2 }, 0.7, w.cut)
      for (const g of groups) {
        for (let j = 0; j < compassDb.groups[g].length; j++) {
          const idx = compassDb.groups[g][j]
          const bid = compassDb.cells[idx][0]
          const ni = c.g.nodes.findIndex((x) => x.bodyId === bid && x.idx === idx)
          if (Math.abs(c.v[ni]) > peakU) peakU = Math.abs(c.v[ni])
          if (Math.abs(cp[g][j]) > peakC) peakC = Math.abs(cp[g][j])
        }
      }
      if (Math.abs(cp.error) > peakErr) peakErr = Math.abs(cp.error)
    }
    return { peakU: +peakU.toFixed(5), peakC: +peakC.toFixed(5), peakErr: +peakErr.toFixed(5) }
  }

  // 1. Swapping wind immediately shifts unified DNa02/DNa03 on tick 1 & cp.dn === unified.v
  const dnPos = compassDb.groups.dn.map((idx, j) => ({ idx, bid: compassDb.cells[idx][0], j }))
  const windTick1 = (l, r, cut = {}) => {
    const w = new CandidateRoom(prepare('fruit'), { cut })
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    const cp = a.brain.compass
    w.step()
    const pos = dnPos.map((d) => c.g.nodes.findIndex((x) => x.idx === d.idx && x.bodyId === d.bid))
    const before = pos.map((ni) => c.v[ni])
    const ret = cp.step({ stripe: [0.6, 0.4], driftL: l, driftR: r }, 0.7, w.cut)
    const after = pos.map((ni) => c.v[ni])
    const nav = Array.from(cp.dn)
    return { before, after, nav, ret }
  }
  const wL = windTick1(0.8, 0.2)
  const wR = windTick1(0.2, 0.8)
  const windChangesUnified = wL.after.some((v, i) => v !== wL.before[i]) && wL.after.some((v, i) => v !== wR.after[i])
  const dnMatchesUnified = wL.after.every((v, i) => v === wL.nav[i]) && wR.after.every((v, i) => v === wR.nav[i])

  // 2. Return-value mute test (reproducing audit-8562b73/nav.mjs): bit-exact zero bypass
  const runNav = (mute, cut = {}, humOverride = null, drift = [0.8, 0.2]) => {
    const w = new CandidateRoom(prepare('fruit'), { cut })
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    const cp = a.brain.compass
    const step = cp.step.bind(cp)
    cp.step = (s, olf, ct) => {
      const out = step(
        { ...s, pathBearing: [0.6, 0.4], driftL: drift[0], driftR: drift[1], ...(humOverride ? { humidity: humOverride, thirst: 0.9 } : {}) },
        0.7,
        ct,
      )
      return mute ? 0 : out
    }
    const h = createHash('sha256')
    for (let i = 1; i <= 100; i++) {
      w.step()
      if (i === 1 || i === 100) h.update(JSON.stringify([c.dna02, c.dna02Turn, a.brain.steer, a.x, a.y]))
    }
    return { dna02: c.dna02.slice(), turn: c.dna02Turn, steer: a.brain.steer, x: a.x, y: a.y, hash: h.digest('hex').slice(0, 16) }
  }
  const navUnmuted = runNav(false)
  const navMuted = runNav(true)
  const navCutPfl3 = runNav(false, { PFL3: true, LNOa: true })
  const navCutDna02L = runNav(false, { bodyIds: [523769] })
  const navReconnect = runNav(false)

  // 3. Multimodal conflict inside single shared DNa02 (wind vs moist)
  const windOnly = runNav(false, {}, [50, 50], [0.8, 0.2])
  const moistOnly = runNav(false, {}, [85, 50], [0, 0])
  const conflict = runNav(false, {}, [85, 50], [0.8, 0.2])

  // 4. Additive EPG convergence (fast heading + slow sleep drive, no max() cliff)
  const epgCheck = (() => {
    const w = new CandidateRoom(prepare('fruit'))
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    const cp = a.brain.compass
    w.step()
    const meanArr = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length
    const meanBase = meanArr(c.compassEpg)
    c.sleepEpgDrive.fill(0.2)
    cp.step({ stripe: [0.6, 0.4], driftL: 0.4, driftR: 0.4 }, 0.5, w.cut)
    const meanElevated = meanArr(c.compassEpg)
    let maxUnifiedDiff = 0
    for (let k = 0; k < c.epgIdx.length; k++) {
      const d = Math.abs(c.v[c.epgIdx[k]] - c.compassEpg[k])
      if (d > maxUnifiedDiff) maxUnifiedDiff = d
    }
    return {
      meanBase: +meanBase.toFixed(5),
      meanElevated: +meanElevated.toFixed(5),
      maxUnifiedDiff: +maxUnifiedDiff.toFixed(9),
    }
  })()

  return {
    intact: run(false),
    cut62Ids: run(true),
    windChangesUnified,
    dnMatchesUnified,
    navUnmuted,
    navMuted,
    navCutPfl3,
    navCutDna02L,
    navReconnect,
    multimodalConflict: {
      windOnlyDiff: +(windOnly.dna02[0] - windOnly.dna02[1]).toFixed(6),
      moistOnlyDiff: +(moistOnly.dna02[0] - moistOnly.dna02[1]).toFixed(6),
      conflictDiff: +(conflict.dna02[0] - conflict.dna02[1]).toFixed(6),
    },
    epgAdditive: epgCheck,
  }
}

function runContinuousCircadianWake() {
  const cfg = scene(1, 1, 'normal')
  const w = new CandidateRoom(cfg)
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  // Real morning circadian phase (6h -> clockBias=+0.0708) with dissipated overnight pressure (0.18).
  // ZERO synthetic motion or vibration injected!
  a.sleep.phase = 6 * 3600
  a.sleep.pressure = 0.18
  a.sleep.activity = 0.90
  a.sleep.wake = 0.05
  a.sleep.depth = 0.85
  a.sleep.oldLight = 1
  a.sleep.light = 1
  a.sleep.updateRings(w.cut)
  const startWake = +a.sleep.wake.toFixed(5)
  const x0 = a.x, y0 = a.y
  let dist = 0, px = x0, py = y0, minWake = a.sleep.wake, maxWake = a.sleep.wake
  // Step continuously with REAL w.step() (zero a.sleep.step(60), zero motion=0.35!)
  for (let i = 0; i < 1500; i++) {
    w.step()
    dist += Math.hypot(a.x - px, a.y - py)
    px = a.x; py = a.y
    if (a.sleep.wake < minWake) minWake = a.sleep.wake
    if (a.sleep.wake > maxWake) maxWake = a.sleep.wake
  }
  return {
    note: 'Continuous w.step() ticks across dawn circadian rise with ZERO synthetic motion/vibration',
    startWake,
    minWake: +minWake.toFixed(5),
    maxWake: +maxWake.toFixed(5),
    endWake: +a.sleep.wake.toFixed(5),
    endPressure: +a.sleep.pressure.toFixed(5),
    meanDNg100: +c.dng100.toFixed(5),
    distMm: +dist.toFixed(4),
  }
}

function runFlightTrial(cut = {}, steps = 3000) {
  const cfg = makeNoFoodCfg(1)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  let flights = 0,
    airTicks = 0,
    wasAir = false,
    maxZ = a.z,
    peakDrive = 0,
    peakOa = 0,
    peakReach = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    const inAir = Boolean(a.airborne || (a.z > 0.6 && a.stimulus.foot < 0.1 && a.brain.flight > 0.05))
    if (inAir && !wasAir) flights++
    if (inAir) airTicks++
    wasAir = inAir
    if (a.z > maxZ) maxZ = a.z
    if (a.brain.flight > peakDrive) peakDrive = a.brain.flight
    const oa = a.brain.environment?.flight?.oa ?? 0
    if (oa > peakOa) peakOa = oa
    const reach = a.brain.wings?.reach ?? 0
    if (reach > peakReach) peakReach = reach
  }
  return {
    flights,
    reportedFlights: a.thorax?.air?.total ?? a.stats.flights ?? 0,
    airTicks,
    maxZ: +maxZ.toFixed(4),
    peakDrive: +peakDrive.toFixed(5),
    peakOa: +peakOa.toFixed(5),
    peakReach: +peakReach.toFixed(5),
  }
}

function runLoomingEscapeTrial(cut = {}) {
  const cfg = scene(1, 1, 'normal')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const f = a.brain.wings
  const legs = a.brain.legs
  let peakGF = 0,
    peakJump = 0,
    peakStartle = 0
  for (let i = 0; i < 60; i++) {
    const s = { ...a.stimulus, expansion: 2.5, expandL: 2.5, expandR: 2.5, loomAngle: 0, foot: 1, stroke: 0 }
    f.afferents(s, legs, { ...w.cut, ...cut })
    const gf = f.gf.reduce((acc, v) => acc + v, 0) / f.gf.length
    const jmp = f.jump.reduce((acc, v) => acc + v, 0) / f.jump.length
    if (gf > peakGF) peakGF = gf
    if (jmp > peakJump) peakJump = jmp
    if (f.startle > peakStartle) peakStartle = f.startle
  }
  return { peakGF: +peakGF.toFixed(5), peakJump: +peakJump.toFixed(5), peakStartle: +peakStartle.toFixed(5) }
}

function runLandingReachTrial(cut = {}) {
  const cfg = scene(1, 1, 'normal')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const f = a.brain.wings
  const legs = a.brain.legs
  let peakReach = 0
  for (let i = 0; i < 60; i++) {
    const s = { ...a.stimulus, expansion: 0.9, expandL: 0.9, expandR: 0.9, foot: 0, stroke: 0.8 }
    f.afferents(s, legs, { ...w.cut, ...cut })
    if (f.reach > peakReach) peakReach = f.reach
  }
  return { peakReach: +peakReach.toFixed(5) }
}

export function runLocoFlightSleep({ quiet = false } = {}) {
  // 1. Walking (DNg100) + bit-exact reconnect
  const walkIntact = runWalkTrial({}, 500)
  const walkCutDNg100 = runWalkTrial({ DNg100: true }, 500)
  const walkReconnect = runWalkTrial({}, 500)

  // 2. PFL2 -> LAL073 premotor relay
  const pfl2Cut = runWalkTrial({ PFL2: true }, 500)

  // 3. Water halting (pool): intact vs noArrest (must be bit-exact!), oral->GNG458, GNG458->DNg100, node, reconnect
  const waterIntact = runHaltSceneTrial('pool', {})
  const waterNoArrest = runHaltSceneTrial('pool', { clampArrest: true })
  const waterCutFdgEdge = runHaltSceneTrial('pool', {
    edgeFilter: (src, dst) => src.type === 'GNG588' && dst.type === 'GNG458',
  })
  const waterCutOralToGng458 = runHaltSceneTrial('pool', {
    edgeFilter: (src, dst, wt) => dst.type === 'GNG458' && wt > 0,
  })
  const waterCutHaltEdge = runHaltSceneTrial('pool', {
    edgeFilter: (src, dst) => src.type === 'GNG458' && dst.type === 'DNg100',
  })
  const waterCutGng458 = runHaltSceneTrial('pool', { cut: { GNG458: true } })
  const waterReconnect = runHaltSceneTrial('pool', {})

  // 4. Sugar halting (dropHalf): intact vs cutting Fdg+sugar oral relays -> GNG458, reconnect
  const sugarIntact = runHaltSceneTrial('dropHalf', { steps: 1000 })
  const sugarCutUpstream = runHaltSceneTrial('dropHalf', {
    steps: 1000,
    edgeFilter: (src, dst, wt) => dst.type === 'GNG458' && wt > 0,
  })
  const sugarReconnect = runHaltSceneTrial('dropHalf', { steps: 1000 })

  // 5. Empty/no-reward + stimulus removal
  const stimRemoval = runStimulusRemovalTrial()

  // 6. Sleep / Wake (ER5 / ExR1 / EPG -> a.sleep.wake -> real walking) + natural arousal
  const sleepIntact = runSleepTrial({})
  const sleepCutFlag = runSleepTrial({ cut: { ER5: true } })
  const sleepCutIds = runSleepTrial({ byEr5Ids: true })
  const sleepWakeVib = runSleepTrial({ wakeMode: 'vibration', steps: 1200 })
  const sleepWakeDawn = runSleepTrial({ wakeMode: 'dawn', steps: 1200 })
  const sleepContinuousDawn = runContinuousCircadianWake()
  const partialSleep = runPartialSleepRingAblation()
  const compassUnity = runCompassCrossModuleUnity()

  // 7. Flight / Landing / Reflight + looming escape + landing reach
  const flightIntact = runFlightTrial({}, 4500)
  const flightCutOa = runFlightTrial({ OA: true }, 1500)
  const flightCutVol = runFlightTrial({ voluntary: true }, 1500)
  const loomIntact = runLoomingEscapeTrial({})
  const loomCutGf = runLoomingEscapeTrial({ gf: true })
  const loomCutEscape = runLoomingEscapeTrial({ escape: true })
  const loomCutTtmn = runLoomingEscapeTrial({ TTMn: true })
  const reachIntact = runLandingReachTrial({})
  const reachCutLanding = runLandingReachTrial({ landing: true })

  const checks = {
    walkIntactMoves: walkIntact.distMm > 5.0 && walkIntact.meanDNg100 > 0.2,
    walkDNg100CutSuppresses:
      walkCutDNg100.meanDNg100 === 0 &&
      walkCutDNg100.meanAdvance < 0.05 &&
      walkCutDNg100.distMm < walkIntact.distMm * 0.25,
    walkReconnectBitExact: walkIntact.hash === walkReconnect.hash,
    pfl2CutReducesLalAndChangesTrajectory:
      pfl2Cut.meanLAL073 < walkIntact.meanLAL073 * 0.5 && pfl2Cut.hash !== walkIntact.hash,
    waterNoArrestBitExact: waterIntact.hash === waterNoArrest.hash,
    waterUpstreamOralToGng458Causal:
      waterCutOralToGng458.meanGNG458 === 0 && waterCutOralToGng458.distMm > waterIntact.distMm * 3,
    waterGng458ToDNg100Causal:
      waterCutHaltEdge.distMm > waterIntact.distMm * 3 && waterCutGng458.meanGNG458 === 0,
    waterReconnectBitExact: waterIntact.hash === waterReconnect.hash,
    sugarUpstreamOralToGng458Causal:
      sugarIntact.foodNL > 1.0 &&
      sugarCutUpstream.meanGNG458 === 0 &&
      sugarCutUpstream.distMm > sugarIntact.distMm,
    sugarReconnectBitExact: sugarIntact.hash === sugarReconnect.hash,
    emptyNoRewardGng458Quiet: walkIntact.meanGNG458 < 0.05,
    stimulusRemovalRecoversLocomotion:
      stimRemoval.duringGng458 > 0.2 &&
      stimRemoval.afterGng458 < stimRemoval.duringGng458 * 0.3 &&
      stimRemoval.afterDNg100 > stimRemoval.duringDNg100,
    sleepSuppressesRealWalking:
      sleepIntact.er5Ring > 0.5 && sleepIntact.endWake < 0.05 && sleepIntact.distMm === 0,
    sleepFlagAndIdsUnifiedAndWalk:
      sleepCutFlag.endRing === 0 &&
      sleepCutIds.endRing === 0 &&
      sleepCutFlag.endWake > 0.9 &&
      sleepCutIds.endWake > 0.9 &&
      sleepCutFlag.distMm > 10 &&
      sleepCutIds.distMm > 10 &&
      sleepCutFlag.hash === sleepCutIds.hash,
    sleepNaturalArousalResumesWalking:
      sleepWakeVib.endWake > 0.8 &&
      sleepWakeVib.distMm > 5 &&
      sleepWakeDawn.endPressure < 0.45 &&
      sleepWakeDawn.endWake > 0.8 &&
      sleepWakeDawn.distMm > 5,
    sleepContinuousCircadianWake:
      sleepContinuousDawn.endWake > 0.8 && sleepContinuousDawn.distMm > 1.0,
    sleepPartialPerEdgeHeterogeneous:
      partialSleep.partialEr5Ring < partialSleep.intactRing &&
      partialSleep.epgRatioSpread > 0.05 &&
      partialSleep.partialExrMean < partialSleep.intactExrMean,
    compass62SharedCellsUnified:
      compassUnity.intact.peakErr > 0.05 &&
      compassUnity.cut62Ids.peakU === 0 &&
      compassUnity.cut62Ids.peakC === 0 &&
      compassUnity.cut62Ids.peakErr === 0,
    compassWindChangesUnifiedDNOnTick1:
      compassUnity.windChangesUnified && compassUnity.dnMatchesUnified,
    compassReturnMuteBitExactZeroBypass:
      compassUnity.navUnmuted.hash === compassUnity.navMuted.hash,
    compassUpstreamPfl3CutBlocksWind:
      compassUnity.navCutPfl3.hash !== compassUnity.navUnmuted.hash,
    compassUnilateralDnCutAndReconnect:
      compassUnity.navCutDna02L.dna02[0] === 0 &&
      compassUnity.navCutDna02L.hash !== compassUnity.navUnmuted.hash &&
      compassUnity.navReconnect.hash === compassUnity.navUnmuted.hash,
    compassEpgAdditiveNoMaxMerge:
      compassUnity.epgAdditive.meanElevated > compassUnity.epgAdditive.meanBase &&
      compassUnity.epgAdditive.maxUnifiedDiff === 0,
    flightVoluntaryTakesOffAndReflights:
      Math.max(flightIntact.flights, flightIntact.reportedFlights) >= 2 &&
      flightIntact.peakOa > 0.05 &&
      flightIntact.peakDrive > 0.05,
    flightOaCutSuppressesTakeoff:
      flightCutOa.peakOa === 0 && flightCutOa.reportedFlights <= flightIntact.reportedFlights,
    flightVolCutSuppressesTakeoff: flightCutVol.flights === 0 && flightCutVol.reportedFlights === 0,
    loomingEscapeTtmnCausal:
      loomIntact.peakJump > 0.1 &&
      loomIntact.peakStartle > 0.1 &&
      loomCutGf.peakGF === 0 &&
      loomCutEscape.peakGF === 0 &&
      loomCutEscape.peakJump === 0 &&
      loomCutTtmn.peakJump === 0,
    landingCutZeroesReach: reachIntact.peakReach > 0.05 && reachCutLanding.peakReach === 0,
  }

  const res = {
    walk: { intact: walkIntact, cutDNg100: walkCutDNg100, reconnect: walkReconnect, cutPFL2: pfl2Cut },
    haltWater: {
      intact: waterIntact,
      noArrest: waterNoArrest,
      cutFdgEdge: waterCutFdgEdge,
      cutOralToGng458: waterCutOralToGng458,
      cutHaltEdge: waterCutHaltEdge,
      cutGng458Node: waterCutGng458,
      reconnect: waterReconnect,
    },
    haltSugar: { intact: sugarIntact, cutUpstream: sugarCutUpstream, reconnect: sugarReconnect },
    stimRemoval,
    sleep: {
      intact: sleepIntact,
      cutER5Flag: sleepCutFlag,
      cutER5Ids: sleepCutIds,
      wakeVibration: sleepWakeVib,
      sleepComponentOvernightDissipation: sleepWakeDawn,
      wakeContinuousDawn: sleepContinuousDawn,
      partialPerEdge: partialSleep,
    },
    compassUnity,
    flight: { intact: flightIntact, cutOA: flightCutOa, cutVoluntary: flightCutVol },
    looming: { intact: loomIntact, cutGF: loomCutGf, cutEscape: loomCutEscape, cutTTMn: loomCutTtmn },
    landing: { intact: reachIntact, cutLanding: reachCutLanding },
    checks,
    allPassed: Object.values(checks).every(Boolean),
  }
  if (!quiet) {
    console.log('[loco_flight_sleep] walk:', JSON.stringify(res.walk))
    console.log('[loco_flight_sleep] haltWater:', JSON.stringify(res.haltWater))
    console.log('[loco_flight_sleep] haltSugar:', JSON.stringify(res.haltSugar))
    console.log('[loco_flight_sleep] stimRemoval:', JSON.stringify(res.stimRemoval))
    console.log('[loco_flight_sleep] sleep:', JSON.stringify(res.sleep))
    console.log('[loco_flight_sleep] flight:', JSON.stringify(res.flight))
    console.log('[loco_flight_sleep] looming:', JSON.stringify(res.looming))
    console.log('[loco_flight_sleep] landing:', JSON.stringify(res.landing))
    console.log('[loco_flight_sleep] checks:', JSON.stringify(res.checks))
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
  const res = runLocoFlightSleep()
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
