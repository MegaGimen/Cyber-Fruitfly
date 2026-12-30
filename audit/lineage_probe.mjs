// Same-version CandidateRoom reproduction & offspring lineage probe.
// Fixes all 15CC readout bugs:
// - Reads real w.links[0].seal, male store.sperm/ejected, female tract.spermReceived/stored
// - Tracks sitesMs, frontLegMs, songMotorMs, m.muscle.song emission, female hearing power
// - Validates the readout against a positive synthetic Seal/sperm fixture
// - Records exact pre-step emergenceMs and explicit cross-world transferMap
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { develop } from '../unified/time.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

function readPairMetrics(w, link, tracker) {
  const { male: m, female: f, seal } = link
  const sep = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
  if (sep < tracker.minSepMm) tracker.minSepMm = sep
  if (sep < 3) tracker.nearMs += 10
  const sites = (m.stimulus?.sites ?? []).filter((s) => s.donor === f.id)
  if (sites.length) tracker.sitesMs += 10
  if (sites.some((s) => s.leg === 0 || s.leg === 1)) tracker.frontLegMs += 10
  if ((m.brain?.songMotor ?? 0) > 0.1) tracker.songMotorMs += 10
  const emit = m.muscle?.song ?? 0
  if (emit > 0) tracker.emissionPositiveMs += 10
  if (emit > 0.1) tracker.emissionAbove01Ms += 10
  if (emit > tracker.peakEmission) tracker.peakEmission = emit
  const sig = f.thirstCandidate?.hearing?.power ?? 0
  if (sig > tracker.peakFemaleHearing) tracker.peakFemaleHearing = sig
  if (seal.clasp > tracker.peakClasp) tracker.peakClasp = seal.clasp
  if (seal.engaged) tracker.engagedMs += 10
  if (f.brain?.banc) {
    const pc1 = f.brain.banc.pC1.reduce((s, v) => s + v, 0) / f.brain.banc.pC1.length
    const vpo = f.brain.banc.vpo.reduce((s, v) => s + v, 0) / f.brain.banc.vpo.length
    if (pc1 > tracker.peakFemalePC1) tracker.peakFemalePC1 = pc1
    if (vpo > tracker.peakFemaleVPO) tracker.peakFemaleVPO = vpo
    if (f.brain.banc.aperture > tracker.peakFemaleOpening) tracker.peakFemaleOpening = f.brain.banc.aperture
  }
}

function makeTracker(link) {
  const { male: m, female: f } = link
  return {
    initialMaleSperm: m.reproductive.store.sperm,
    initialMaleEjected: m.reproductive.store.ejected,
    initialFemaleSpermReceived: f.reproductive.tract.spermReceived,
    minSepMm: 1e6,
    nearMs: 0,
    sitesMs: 0,
    frontLegMs: 0,
    songMotorMs: 0,
    emissionPositiveMs: 0,
    emissionAbove01Ms: 0,
    peakEmission: 0,
    peakFemaleHearing: 0,
    peakFemalePC1: 0,
    peakFemaleVPO: 0,
    peakFemaleOpening: 0,
    peakClasp: 0,
    engagedMs: 0,
  }
}

function finalizeTracker(w, link, tr) {
  const { male: m, female: f, seal } = link
  const finalMaleSperm = m.reproductive.store.sperm
  const ejected = m.reproductive.store.ejected - tr.initialMaleEjected
  const spermReceived = f.reproductive.tract.spermReceived - tr.initialFemaleSpermReceived
  const stored = f.reproductive.tract.stored
  assert.ok(Math.abs(tr.initialMaleSperm - finalMaleSperm - ejected) < 1e-9, 'male sperm conservation failed')
  assert.ok(Math.abs(ejected - spermReceived) < 1e-9, 'pair sperm conservation failed')
  return {
    minSepMm: r(tr.minSepMm, 3),
    nearMs: tr.nearMs,
    sitesMs: tr.sitesMs,
    frontLegMs: tr.frontLegMs,
    songMotorMs: tr.songMotorMs,
    emissionPositiveMs: tr.emissionPositiveMs,
    emissionAbove01Ms: tr.emissionAbove01Ms,
    peakEmission: r(tr.peakEmission, 4),
    peakFemaleHearing: r(tr.peakFemaleHearing, 4),
    peakFemalePC1: r(tr.peakFemalePC1, 3),
    peakFemaleVPO: r(tr.peakFemaleVPO, 3),
    peakFemaleOpening: r(tr.peakFemaleOpening, 3),
    peakClasp: r(tr.peakClasp, 4),
    engagedMs: tr.engagedMs,
    events: seal.events.length,
    initialMaleSperm: tr.initialMaleSperm,
    finalMaleSperm,
    ejected,
    spermReceived,
    stored,
    depositedEggs: w.deposited ?? 0,
    spermConserved: true,
    mated: tr.engagedMs > 0 && ejected > 0 && spermReceived === ejected,
  }
}

// Positive self-check proving readPairMetrics/finalizeTracker detects real lock & transfer
function runPositiveFixture() {
  const link = {
    male: { id: 1, x: 0, y: 0, z: 0, stimulus: { sites: [{ donor: 2, leg: 0 }] }, brain: { songMotor: 0.5 }, muscle: { song: 0.4 }, reproductive: { store: { sperm: 100, ejected: 0 } } },
    female: { id: 2, x: 1, y: 0, z: 0, thirstCandidate: { hearing: { power: 0.5 } }, brain: { banc: { pC1: [0.8], vpo: [0.7], aperture: 0.6 } }, reproductive: { tract: { spermReceived: 0, stored: 0 } } },
    seal: { clasp: 0.72, engaged: 1, events: [{ type: 'engage', t: 0.01 }] },
  }
  const w = { deposited: 0 }
  const tr = makeTracker(link)
  readPairMetrics(w, link, tr)
  link.male.reproductive.store.sperm = 75
  link.male.reproductive.store.ejected = 25
  link.female.reproductive.tract.spermReceived = 25
  link.female.reproductive.tract.stored = 25
  const res = finalizeTracker(w, link, tr)
  assert.ok(res.mated && res.engagedMs === 10 && res.ejected === 25 && res.spermReceived === 25)
  return { passed: true, engagedMs: res.engagedMs, ejected: res.ejected, spermReceived: res.spermReceived }
}

// Arm A: unmated court (60 s)
function runUnmatedCourt() {
  const w = new CandidateRoom(prepare('court'))
  const link = w.links[0]
  assert.ok(link && link.male && link.female, 'court scene must expose w.links[0]')
  const tr = makeTracker(link)
  for (let k = 0; k < 6000; k++) {
    w.step()
    readPairMetrics(w, link, tr)
  }
  return { simSeconds: 60, ...finalizeTracker(w, link, tr) }
}

// Arm B: fertilized lay -> isolated egg -> develop() -> adult -> 60 s autonomous life
function runFertilizedLineage() {
  const w = new CandidateRoom(prepare('lay'))
  const mother = w.flies[0]
  assert.ok(mother.reproductive.tract.uterus.fertilized, 'lay mother must start fertilized')
  while (!w.deposited && w.ms < 60000 && mother.alive) w.step()
  if (!w.deposited) return { laid: false, layMs: w.ms, motherAlive: mother.alive }
  const layMs = w.ms
  const egg = structuredClone(w.brood[0])
  const laidRecord = mother.reproductive.tract.eggs.at(-1)
  assert.ok(laidRecord && laidRecord.fertilized === true && egg.stage === 0, 'laid egg must have verified fertilization record')
  const childCfg = {
    ...prepare('thirstSolo'),
    flies: [],
    brood: [egg],
    initialMs: layMs,
  }
  const childWorld = new CandidateRoom(childCfg)
  let devSteps = 0
  while (!childWorld.flies.length && childWorld.brood[0]?.stage < 5 && devSteps < 1000) {
    const q = childWorld.brood[0]
    const dt = Math.min(3600000, Math.max(1, Math.ceil((q.span - q.elapsed) * 1000)))
    childWorld.ms += dt
    childWorld.t = childWorld.ms / 1000
    develop(childWorld, dt / 1000)
    devSteps++
  }
  if (!childWorld.flies.length) {
    return { laid: true, layMs, emerged: false, finalStage: childWorld.brood[0]?.stage ?? null }
  }
  const emergenceMs = childWorld.ms // BEFORE stepping child for 60 s!
  const child = childWorld.flies[0]
  const startWater = child.thermal.water
  const startEnergy = child.e
  let px = child.x, py = child.y, distMm = 0
  for (let k = 0; k < 6000; k++) {
    childWorld.step()
    distMm += Math.hypot(child.x - px, child.y - py)
    px = child.x; py = child.y
  }
  const endMs = childWorld.ms
  return {
    laid: true,
    emerged: true,
    transferMap: {
      sourceWorld: {
        motherLocalId: mother.id,
        layMs,
        eggStage: egg.stage,
        fertilized: laidRecord.fertilized,
        spermUsed: laidRecord.spermUsed,
        fertilizedAt: r(laidRecord.fertilizedAt, 3),
      },
      childWorld: { childLocalId: child.id, childSex: child.sex, emergenceMs, endMs, observationMs: endMs - emergenceMs },
    },
    childAlive: child.alive,
    distanceMm: r(distMm, 2),
    foodNL: r(child.stats.foodNL, 3),
    waterNL: r(child.stats.waterNL, 3),
    startWater: r(startWater, 4),
    endWater: r(child.thermal.water, 4),
    startEnergy: r(startEnergy, 4),
    endEnergy: r(child.e, 4),
  }
}

const positiveFixture = runPositiveFixture()
const unmatedCourt = runUnmatedCourt()
const fertilizedLineage = runFertilizedLineage()

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  scope: 'Fixed readout using w.links[0].seal, male store.ejected, female tract.spermReceived, positive fixture check, pre-step emergenceMs, and explicit cross-world transferMap.',
  positiveFixture,
  unmatedCourt,
  fertilizedLineage,
}
const dest = process.argv[2] ?? 'results/audit/phase15ce_lineage.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out, null, 2))
