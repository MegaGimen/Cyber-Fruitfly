// Same-version CandidateRoom reproduction & offspring lineage probe.
// Strictly separates:
// - Arm A: unmated male + virgin female courtship/mating attempt (60 s)
// - Arm B: pre-fertilized lay -> isolated egg -> develop() -> adult emergence -> 60 s autonomous life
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

// Arm A: unmated court (60 s)
function runUnmatedCourt() {
  const w = new CandidateRoom(prepare('court'))
  const m = w.flies.find((x) => x.sex === 'M')
  const f = w.flies.find((x) => x.sex === 'F')
  assert.ok(m && f, 'court scene must contain M and F')
  let minSepMm = 1e6, contactTicks = 0, songTicks = 0, claspTicks = 0, lockTicks = 0
  let maxFemalePC1 = 0, maxFemaleVPO = 0, maxFemaleOpening = 0
  const maxTransfer = () => m.reproductive?.tract?.transferred ?? m.stats?.transfers ?? 0
  const startTransfer = maxTransfer()
  for (let k = 0; k < 6000; k++) {
    w.step()
    const sep = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
    if (sep < minSepMm) minSepMm = sep
    if (sep < 3.0) contactTicks++
    if ((m.brain.songMotor ?? 0) > 0.1) songTicks++
    if (w.link?.clasp) claspTicks++
    if (w.link?.locked) lockTicks++
    if (f.brain.banc) {
      const pc1 = f.brain.banc.pC1.reduce((s, v) => s + v, 0) / f.brain.banc.pC1.length
      const vpo = f.brain.banc.vpo.reduce((s, v) => s + v, 0) / f.brain.banc.vpo.length
      if (pc1 > maxFemalePC1) maxFemalePC1 = pc1
      if (vpo > maxFemaleVPO) maxFemaleVPO = vpo
      if (f.brain.banc.aperture > maxFemaleOpening) maxFemaleOpening = f.brain.banc.aperture
    }
  }
  return {
    simSeconds: 60,
    minSepMm: r(minSepMm, 3),
    contactS: r(contactTicks * 0.01, 2),
    songS: r(songTicks * 0.01, 2),
    claspS: r(claspTicks * 0.01, 2),
    lockS: r(lockTicks * 0.01, 2),
    transfers: maxTransfer() - startTransfer,
    depositedEggs: w.deposited ?? 0,
    maxFemalePC1: r(maxFemalePC1, 3),
    maxFemaleVPO: r(maxFemaleVPO, 3),
    maxFemaleOpening: r(maxFemaleOpening, 3),
    mated: (w.deposited ?? 0) > 0 || maxTransfer() > startTransfer,
  }
}

// Arm B: fertilized lay -> isolated egg -> develop() -> adult -> 60 s autonomous life
function runFertilizedLineage() {
  const layCfg = prepare('lay')
  const w = new CandidateRoom(layCfg)
  const mother = w.flies[0]
  assert.ok(mother.reproductive.tract.uterus.fertilized, 'lay mother must start fertilized')
  while (!w.deposited && w.ms < 60000 && mother.alive) w.step()
  if (!w.deposited) {
    return { laid: false, layMs: w.ms, motherAlive: mother.alive, childRun: null }
  }
  const egg = structuredClone(w.brood[0])
  const childCfg = {
    ...prepare('thirstSolo'),
    flies: [],
    brood: [egg],
    initialMs: w.ms,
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
    return { laid: true, layMs: w.ms, emerged: false, finalStage: childWorld.brood[0]?.stage ?? null, childRun: null }
  }
  const child = childWorld.flies[0]
  const startWater = child.thermal.water
  const startEnergy = child.e
  let px = child.x, py = child.y, distMm = 0
  for (let k = 0; k < 6000; k++) {
    childWorld.step()
    distMm += Math.hypot(child.x - px, child.y - py)
    px = child.x; py = child.y
  }
  return {
    laid: true,
    layMs: w.ms,
    emerged: true,
    emergenceMs: childWorld.ms,
    childSex: child.sex,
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

const unmatedCourt = runUnmatedCourt()
const fertilizedLineage = runFertilizedLineage()

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  scope: 'Same-version CandidateRoom probe. Strictly separates unmated pair courtship/mating from pre-fertilized lay -> isolated egg development -> adult autonomous life.',
  unmatedCourt,
  fertilizedLineage,
}
const dest = process.argv[2] ?? 'results/audit/phase15cc_lineage.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out, null, 2))
