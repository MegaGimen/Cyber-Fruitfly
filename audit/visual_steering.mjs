// Priority 3 independent audit: Unified MaleCNS DNa02/DNa01 visual steering,
// real synaptic lesions, bit-exact reconnect, and retired wall-avoid bypass check.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { readFileSync } from 'node:fs'

function provenance() {
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', { encoding: 'utf8' }).trim()
    gitDirty = st.length > 0
  } catch {}
  const candSha = createHash('sha256').update(readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url))).digest('hex')
  const circSha = createHash('sha256').update(readFileSync(new URL('../thirst_circuit/circuit.json', import.meta.url))).digest('hex')
  return { gitHead, gitDirty, candidateSha256: candSha, circuitSha256: circSha }
}

function runCase(scene, label, { steps = 2000, cut = {}, visualPosControl = false, scrambleWall = false } = {}) {
  const cfg = prepare(scene)
  if (Object.keys(cut).length) cfg.cut = { ...(cfg.cut ?? {}), ...cut }
  const w = new CandidateRoom(cfg, { cut, visualPosControl })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const hash = createHash('sha256')
  let peakLightDrive = 0
  let wallPoisonHits = 0

  if (scrambleWall) {
    const origPremotor = a.brain.environment.premotor.bind(a.brain.environment)
    a.brain.environment.premotor = (brain, s, cutArg) => {
      s.wallL = wallPoisonHits % 2 ? 9.9 : -9.9
      s.wallR = wallPoisonHits % 2 ? -9.9 : 9.9
      s.front = 9.9
      wallPoisonHits++
      return origPremotor(brain, s, cutArg)
    }
  }

  for (let i = 0; i < steps; i++) {
    w.step()
    const ld = Math.abs(c.lightDrive ?? 0)
    if (ld > peakLightDrive) peakLightDrive = ld
    hash.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
        c.dna02[0],
        c.dna02[1],
        c.dna01[0],
        c.dna01[1],
        c.lightDrive ?? 0,
        a.brain.steer,
      ]),
    )
  }
  assert.ok(w.maxError < 1e-5, `visual ${scene}/${label} maxError=${w.maxError}`)
  const row = {
    scene,
    label,
    steps,
    alive: a.alive,
    foodNL: +a.stats.foodNL.toFixed(4),
    waterNL: +a.stats.waterNL.toFixed(4),
    peakLightDrive: +peakLightDrive.toFixed(6),
    wallZeroHits: a.thirstCandidate.wallZeroHits,
    wallPoisonHits,
    maxError: w.maxError,
    hash: hash.digest('hex'),
  }
  globalThis.gc?.()
  return row
}

export function runVisualSteeringAudit({ quiet = false } = {}) {
  const results = {}
  const checks = {}
  for (const scene of ['screen', 'screenMirror']) {
    const control = runCase(scene, 'control')
    const cutInputs = runCase(scene, 'cutVisualInputs', { cut: { LT51: true, LC33: true, LLPC1: true } })
    const cutDisconnect = runCase(scene, 'cutDisconnect', { cut: { disconnect: true } })
    const cutDNa02 = runCase(scene, 'cutDNa02', { cut: { DNa02: true } })
    const cutDNa01DNa02 = runCase(scene, 'cutDNa01DNa02', { cut: { DNa01: true, DNa02: true } })
    const poisoned = runCase(scene, 'poisonedWallAvoid', { scrambleWall: true })
    const posCtrl = runCase(scene, 'positiveControl', { visualPosControl: true })
    const reconnect = runCase(scene, 'reconnect_control')
    results[scene] = { control, cutInputs, cutDisconnect, cutDNa02, cutDNa01DNa02, poisoned, posCtrl, reconnect }

    checks[`${scene}_visualActive`] = control.peakLightDrive > 0.05 && control.alive
    checks[`${scene}_cutInputsChanged`] = cutInputs.hash !== control.hash
    checks[`${scene}_cutDisconnectZero`] = cutDisconnect.peakLightDrive === 0
    checks[`${scene}_cutDNa02Changed`] = cutDNa02.hash !== control.hash
    checks[`${scene}_cutDNa01DNa02Zero`] = cutDNa01DNa02.peakLightDrive === 0
    checks[`${scene}_wallZeroHitsAll`] = control.wallZeroHits === control.steps
    checks[`${scene}_wallAvoidNoLeakBitExact`] = poisoned.wallPoisonHits === control.steps && poisoned.hash === control.hash
    checks[`${scene}_positiveControlDetected`] = posCtrl.hash !== control.hash
    checks[`${scene}_reconnectBitExact`] = reconnect.hash === control.hash

    if (!quiet) {
      console.log(
        `[visual] ${scene.padEnd(12)} ctrl(f=${control.foodNL.toFixed(1)},peak=${control.peakLightDrive.toFixed(3)}) cutInDiff=${cutInputs.hash !== control.hash} cutDisc=${cutDisconnect.peakLightDrive} cutDN2Diff=${cutDNa02.hash !== control.hash} cutDN12=${cutDNa01DNa02.peakLightDrive} leakFree=${poisoned.hash === control.hash} posCtrl=${posCtrl.hash !== control.hash} reconn=${reconnect.hash === control.hash}`,
      )
    }
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) console.log('[visual] checks:', JSON.stringify(checks))
  return { ...provenance(), timestamp: new Date().toISOString(), results, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIdx = process.argv.indexOf('--out')
  const outPath = outIdx >= 0 ? process.argv[outIdx + 1] : null
  const out = runVisualSteeringAudit()
  if (outPath) {
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n')
    console.log('WROTE:', outPath)
  }
  if (!out.allPassed) process.exitCode = 1
}
