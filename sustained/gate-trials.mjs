import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { tag, spec, initial, until, build, step, branch, audit } from './matched.mjs'
import { attachGate, switchGate, variants } from './gate.mjs'
import { procedure, calculate, trialSeeds } from './tether.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { sample } from '../habitat/daily.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
const root = new URL('../results/night/', import.meta.url)
const copy = (x) => JSON.parse(JSON.stringify(x))
const modes = Object.keys(variants).filter((k) => k !== 'open')
export async function version() {
  const h = createHash('sha256')
    .update(await procedure())
    .update(tag)
  for (const f of ['PLP.md', 'gate.mjs', 'gate-trials.mjs', 'matched.mjs', 'coupling.json'])
    h.update(f).update(await readFile(new URL(f, import.meta.url)))
  return h.digest('hex')
}
export async function restore() {
  const dir = process.env.CYBER_FLIGHT_STATES
  if (dir) {
    const bytes = await readFile(join(dir, '41400000.v8.gz'))
    const old = restoreTree(bytes, () => ({ w: build(), book: {} }), tag)
    assert.equal(old.w.ms, initial)
    return old.w
  }
  const w = build()
  while (w.ms < initial) step(w, initial)
  return w
}
export async function observe() {
  const raw = JSON.parse(await readFile(new URL('short-bouts.json', root)))
  assert.equal(raw.source, tag)
  const hash = await version()
  const w = attachGate(await restore(), modes, 'open')
  const snapshots = new Map()
  assert.deepEqual(audit(w), raw.starting)
  while (w.ms < until) {
    step(w, until)
    const key = w.ms - 10
    if (raw.starts.includes(key)) snapshots.set(key, saveTree(w, hash))
  }
  assert.deepEqual(raw.final, copy(sample(w)))
  assert.equal(snapshots.size, raw.starts.length)
  const records = []
  for (const [key, bundle] of snapshots) {
    const ref = raw.data.find((x) => x.start === key && x.arm === 'intact')
    for (const arm of Object.keys(variants)) {
      const a = restoreTree(bundle, () => attachGate(build(), modes, 'open'), hash)
      const f = a.flies[0].brain.wings
      assert.equal(f.motorSource, a.flies[0].brain.environment.flight)
      switchGate(a, arm)
      const readout = []
      const previous = a.stepUntil.bind(a)
      const unit = f.tests[f.activeGate ?? 0]
      let landed = false
      a.stepUntil = (end) => {
        const ms = previous(end)
        if (!landed) {
          const r = [a.ms, ...unit.visual, ...unit.motor, ...unit.bypass, ...unit.plp, ...unit.brake]
          assert.ok(r.every(Number.isFinite))
          readout.push(r.map((x) => +x.toFixed(8) || 0))
          landed = !!a.flies[0].physical.support
        }
        return ms
      }
      const trial = branch(a, 'intact', key)
      assert.deepEqual(trial.trace[0], ref.trace[0])
      if (arm === 'open' || arm === 'cut') assert.deepEqual(trial, ref)
      assert.equal(readout.length, trial.trace.length - 1)
      records.push({ ...trial, arm, readout })
      const peak = Math.max(...trial.trace.map((x) => x[3]))
      console.log(
        key,
        arm,
        trial.firstContact ? trial.firstContact - key : null,
        peak.toFixed(3),
        trial.episode?.clear,
        trial.rim,
      )
    }
  }
  const payload = {
    spec: spec.id,
    version: hash,
    columns: raw.columns,
    variants,
    starts: raw.starts,
    readout: 'ms opticL opticR relayL relayR directL directR plpL plpR DNa10_L DNa10_R'.split(' '),
    records,
  }
  const path = new URL('plp-trials.json', root)
  if (process.argv.includes('--check')) assert.deepEqual(payload, JSON.parse(await readFile(path)))
  else {
    await writeFile(path.pathname + '.part', JSON.stringify(payload) + '\n')
    await rename(path.pathname + '.part', path)
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assert.deepEqual(lock, await seal())
  if (process.argv.includes('--tether'))
    await calculate('plp-tether', trialSeeds, ['full'], await version(), () => (w) => attachGate(w))
  else await observe()
}
