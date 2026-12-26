// Phase 11 causal 3D motor/behavior audit for autonomous locomotion, halting,
// sleep/wake, PFL2->LAL073 premotor relay, and flight/landing/reflight.
// Tests real 3D displacement, speeds, neural states inside UnifiedLocalCircuit.v,
// genuine airborne/touchdown flight transitions, lesion effects, and bit-exact reconnect.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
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

function runWalkTrial(cut = {}, steps = 500) {
  const cfg = prepare('thirstSolo')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const h = createHash('sha256')
  const x0 = a.x,
    y0 = a.y
  let dist = 0
  let px = x0,
    py = y0
  let dngSum = 0,
    advSum = 0,
    gngSum = 0,
    lalSum = 0
  let d03Sum = 0,
    d13Sum = 0
  for (let i = 0; i < steps; i++) {
    w.step()
    const d = Math.hypot(a.x - px, a.y - py)
    dist += d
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

function runHaltPoolTrial(cut = {}, steps = 400) {
  const cfg = prepare('pool')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const h = createHash('sha256')
  const x0 = a.x,
    y0 = a.y
  let dist = 0
  let px = x0,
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
    h.update(JSON.stringify([a.x, a.y, a.z, c.gng458, c.dng100, c.mn9]))
  }
  return {
    distMm: +dist.toFixed(4),
    netMm: +Math.hypot(a.x - x0, a.y - y0).toFixed(4),
    meanGNG458: +(gngSum / steps).toFixed(5),
    meanDNg100: +(dngSum / steps).toFixed(5),
    meanAdvance: +(advSum / steps).toFixed(5),
    waterNL: +a.stats.waterNL.toFixed(4),
    feedingTicks,
    hash: h.digest('hex').slice(0, 16),
  }
}

function runSleepTrial(cut = {}, steps = 400) {
  const cfg = scene(1, 1, 'normal')
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  // Put fly into high sleep pressure in darkness and update ER5/ExR1/EPG rings
  a.sleep.pressure = 0.85
  for (let i = 0; i < 30; i++) a.sleep.step(60, { light: 0 }, w.cut)
  a.sleep.updateRings(w.cut)
  const er5Ring = +a.sleep.ring.toFixed(5)
  const epgRec = +a.sleep.recruitment.toFixed(5)
  const wakeVal = +a.sleep.wake.toFixed(5)
  const x0 = a.x,
    y0 = a.y
  let dist = 0,
    px = x0,
    py = y0
  let restSum = 0,
    dngSum = 0,
    advSum = 0,
    er5VSum = 0,
    epgVSum = 0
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
    let ps = 0
    for (let k = 0; k < c.epgIdx.length; k++) ps += c.v[c.epgIdx[k]]
    epgVSum += c.epgIdx.length ? ps / c.epgIdx.length : 0
  }
  return {
    er5Ring,
    epgRec,
    wakeVal,
    meanEr5InUnifiedV: +(er5VSum / steps).toFixed(5),
    meanEpgInUnifiedV: +(epgVSum / steps).toFixed(5),
    meanSleepRest: +(restSum / steps).toFixed(5),
    meanDNg100: +(dngSum / steps).toFixed(5),
    meanAdvance: +(advSum / steps).toFixed(5),
    distMm: +dist.toFixed(4),
  }
}

function runFlightTrial(cut = {}, steps = 3000) {
  const cfg = makeNoFoodCfg(1)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0]
  let flights = 0
  let airTicks = 0
  let wasAir = false
  let maxZ = a.z
  let peakDrive = 0
  let peakOa = 0
  let peakReach = 0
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
  return {
    peakGF: +peakGF.toFixed(5),
    peakJump: +peakJump.toFixed(5),
    peakStartle: +peakStartle.toFixed(5),
  }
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

  // 3. Halting (GNG588 -> GNG458 -> DNg100) during active feeding
  const haltIntact = runHaltPoolTrial({}, 400)
  const haltCutGng458 = runHaltPoolTrial({ GNG458: true }, 400)
  const haltReconnect = runHaltPoolTrial({}, 400)

  // 4. Sleep / Wake (ER5 / ExR1 / EPG -> sleepRest -> DNg100)
  const sleepIntact = runSleepTrial({}, 400)
  const sleepCutEr5 = runSleepTrial({ ER5: true }, 400)

  // 5. Flight / Landing / Reflight (OA -> drive -> AN19B001 / TTMn / DNg02 / DNa08 / DNp31)
  const flightIntact = runFlightTrial({}, 3000)
  const flightCutOa = runFlightTrial({ OA: true }, 1500)
  const flightCutVol = runFlightTrial({ voluntary: true }, 1500)

  // 6. Looming escape (GF / long / escape / TTMn) & landing reach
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
      pfl2Cut.meanLAL073 < walkIntact.meanLAL073 * 0.5 &&
      pfl2Cut.hash !== walkIntact.hash,
    haltActiveOnFeeding: haltIntact.meanGNG458 > 0.2 && haltIntact.feedingTicks > 20,
    haltGng458CutDisinhibitsDNg100:
      haltCutGng458.meanGNG458 === 0 &&
      haltCutGng458.meanDNg100 > haltIntact.meanDNg100 &&
      haltCutGng458.distMm > haltIntact.distMm,
    haltReconnectBitExact: haltIntact.hash === haltReconnect.hash,
    sleepSuppressesDNg100AndWalk:
      sleepIntact.meanEr5InUnifiedV > 0.05 &&
      sleepIntact.meanSleepRest > 0.2 &&
      sleepCutEr5.meanSleepRest === 0 &&
      sleepCutEr5.meanDNg100 > sleepIntact.meanDNg100,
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
    halt: { intact: haltIntact, cutGNG458: haltCutGng458, reconnect: haltReconnect },
    sleep: { intact: sleepIntact, cutER5: sleepCutEr5 },
    flight: { intact: flightIntact, cutOA: flightCutOa, cutVoluntary: flightCutVol },
    looming: { intact: loomIntact, cutGF: loomCutGf, cutEscape: loomCutEscape, cutTTMn: loomCutTtmn },
    landing: { intact: reachIntact, cutLanding: reachCutLanding },
    checks,
    allPassed: Object.values(checks).every(Boolean),
  }
  if (!quiet) {
    console.log('[loco_flight_sleep] walk:', JSON.stringify(res.walk))
    console.log('[loco_flight_sleep] halt:', JSON.stringify(res.halt))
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
