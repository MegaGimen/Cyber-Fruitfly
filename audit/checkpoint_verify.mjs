// Automated full-state checkpoint/resume bit-exact equivalence test for CandidateRoom.
// Proves that interrupting, serializing to gzipped SHA-256 v8 snapshot, restoring,
// and resuming produces a BIT-FOR-BIT identical trajectory across physical, metabolic,
// neural, endocrine, hygrosensory adaptation, flight, and scheduled event states.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { scene } from '../survival3/layout.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'

function stepAndHash(w, steps, hash) {
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  for (let i = 0; i < steps; i++) {
    w.step()
    hash.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.e,
        a.thermal.water,
        a.stats.foodNL,
        a.stats.waterNL,
        a.h.akh,
        a.h.insulin,
        c.mn9,
        c.dna02[0],
        c.dna02[1],
        c.dna03[0],
        c.dna03[1],
        c.dng13[0],
        c.dng13[1],
        c.bitActivity,
        c.isnActivity,
        c.ipcActivity,
        c.adaptHum[0],
        c.adaptHum[1],
        c.adaptHumSlow[0],
        c.adaptHumSlow[1],
        a.thorax?.air?.total ?? a.stats.flights,
        w.nextEvent ?? 0,
        w.firedScheduledEvents?.length ?? 0,
      ]),
    )
  }
}

function runEquivalenceCase({ name, makeCfg, n1, n2 }) {
  const tag = `ckpt-verify-${name}`
  const factory = () => ({ w: new CandidateRoom(makeCfg()) })

  // Uninterrupted reference
  const ref = factory()
  const hashRef = createHash('sha256')
  stepAndHash(ref.w, n1, hashRef)
  stepAndHash(ref.w, n2, hashRef)
  const digestRef = hashRef.digest('hex')

  // Split with saveCandidate -> restoreCandidate
  const split = factory()
  const hashSplit = createHash('sha256')
  stepAndHash(split.w, n1, hashSplit)
  const buf = saveCandidate(split, tag)
  const resumed = restoreCandidate(buf, factory, tag)
  stepAndHash(resumed.w, n2, hashSplit)
  const digestSplit = hashSplit.digest('hex')

  const aRef = ref.w.flies[0]
  const aRes = resumed.w.flies[0]
  const cRef = aRef.thirstCandidate.circuit
  const cRes = aRes.thirstCandidate.circuit

  const checks = {
    traceHashBitExact: digestRef === digestSplit,
    msMatch: ref.w.ms === resumed.w.ms,
    maxErrorOk: ref.w.maxError < 1e-5 && resumed.w.maxError < 1e-5,
    unifiedVecBitExact:
      cRef.v.every((val, idx) => val === cRes.v[idx]) &&
      cRef.vMean.every((val, idx) => val === cRes.vMean[idx]),
    adaptBitExact:
      cRef.adaptHum[0] === cRes.adaptHum[0] &&
      cRef.adaptHum[1] === cRes.adaptHum[1] &&
      cRef.adaptHumSlow[0] === cRes.adaptHumSlow[0] &&
      cRef.adaptHumSlow[1] === cRes.adaptHumSlow[1],
    endocrineBitExact:
      aRef.endocrine.isn.every((v, i) => v === aRes.endocrine.isn[i]) &&
      aRef.endocrine.prwIn.every((v, i) => v === aRes.endocrine.prwIn[i]) &&
      aRef.endocrine.prw.every((v, i) => v === aRes.endocrine.prw[i]) &&
      aRef.endocrine.ipc.every((v, i) => v === aRes.endocrine.ipc[i]),
    eventsBitExact: JSON.stringify(ref.w.firedScheduledEvents ?? []) === JSON.stringify(resumed.w.firedScheduledEvents ?? []),
  }
  const allPassed = Object.values(checks).every(Boolean)
  const row = {
    name,
    n1,
    n2,
    bytes: buf.length,
    digestRef: digestRef.slice(0, 16),
    digestSplit: digestSplit.slice(0, 16),
    foodNL: +aRef.stats.foodNL.toFixed(4),
    waterNL: +aRef.stats.waterNL.toFixed(4),
    checks,
    allPassed,
  }
  globalThis.gc?.()
  return row
}

export function runCheckpointVerify({ quiet = false } = {}) {
  const cases = [
    {
      name: 'survival3_foraging',
      makeCfg: () => {
        const cfg = scene(1, 1, 'normal')
        cfg.flies[0].energy = 0.34
        cfg.flies[0].water = 0.62
        return cfg
      },
      n1: 200,
      n2: 200,
    },
    {
      name: 'survival3_dust_boundary',
      makeCfg: () => {
        const cfg = scene(1, 1, 'normal')
        cfg.events = [{ at: 2, type: 'dust', load: [0.45, 0, 0.35] }, ...cfg.events]
        return cfg
      },
      n1: 150,
      n2: 150,
    },
    {
      name: 'pool_mid_drinking',
      makeCfg: () => prepare('pool'),
      n1: 250,
      n2: 250,
    },
  ]
  const rows = []
  for (const spec of cases) {
    const r = runEquivalenceCase(spec)
    rows.push(r)
    if (!quiet) console.log('[checkpoint_verify]', JSON.stringify(r))
  }
  const allPassed = rows.every((r) => r.allPassed)
  return { rows, checks: Object.fromEntries(rows.map((r) => [r.name, r.allPassed])), allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const outIdx = args.indexOf('--out')
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null
  let gitHead = 'unknown'
  let gitDirty = null
  try {
    gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
    gitDirty = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
      encoding: 'utf8',
    }).trim().length > 0
  } catch {}
  const res = runCheckpointVerify()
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
