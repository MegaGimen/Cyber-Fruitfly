// node tools/retina/verify.mjs [frozen checkout]. Neither run controls any
// long-running simulation. Compare deterministic short assays including restart.
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

if (process.argv[2] !== '--run') {
  const script = fileURLToPath(import.meta.url)
  const preload = fileURLToPath(new URL('preload.mjs', import.meta.url))
  const run = (native, verify = false) => {
    const args = ['--expose-gc', '--max-old-space-size=168', '--max-semi-space-size=3']
    if (native) args.push('--import', preload)
    args.push(script, '--run', resolve(process.argv[2] ?? '.'))
    const env = { ...process.env, NODE_OPTIONS: '', CF_KERNEL_VERIFY: verify ? '1' : '0' }
    return JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8', env }))
  }
  const js = run(false)
  const native = run(true)
  const verify = run(true, true)
  assert.deepEqual(native.digests, js.digests)
  assert.deepEqual(verify.digests, js.digests)
  console.log(
    JSON.stringify(
      { node: process.versions.node, digests: js.digests, scalarCPU: js.cpu, nativeCPU: native.cpu, match: true },
      null,
      2,
    ),
  )
} else {
  const load = (path) => import(pathToFileURL(resolve(process.argv[3], path)))
  const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
  const { prepare } = await load('integrated/scenes.mjs')
  const { scene } = await load('survival3/layout.mjs')
  const { saveCandidate, restoreCandidate } = await load('thirst_circuit/checkpoint.mjs')
  const digests = {}
  const start = process.cpuUsage()
  for (const key of ['pool', 'dropHalf', 'screen', 'thirstSolo', 'dark', 'restart']) {
    const cfg = ['dark', 'restart'].includes(key) ? scene(1, 1, 'normal') : prepare(key)
    if (key === 'dark') cfg.initialMs = 12 * 3600000 - 1000
    const factory = () => ({ w: new CandidateRoom(structuredClone(cfg)) })
    let { w } = factory()
    const h = createHash('sha256')
    for (let i = 0; i < 250; i++) {
      if (key === 'restart' && i === 125) w = restoreCandidate(saveCandidate({ w }, key), factory, key).w
      w.step()
      const a = w.flies[0],
        c = a.thirstCandidate.circuit
      for (const v of [c.v, c.vMean]) h.update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))
      h.update(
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
          a.thorax.air.total,
          a.sleep.wake,
        ]),
      )
    }
    digests[key] = h.digest('hex')
    globalThis.gc?.()
  }
  const usage = process.cpuUsage(start)
  process.stdout.write(JSON.stringify({ digests, cpu: (usage.user + usage.system) / 1e6 }))
}
