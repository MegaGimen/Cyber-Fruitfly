// Measure the two memory layouts in separate, sequential processes. The
// graph loader checks all contacts and both modes use identical code paths.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const name = fileURLToPath(import.meta.url)
if (process.argv.includes('--measure')) {
  const { loadRuntime } = await import('../observe/world/node.mjs')
  const { trial } = await import('../observe/world/study.mjs')
  const engine = await loadRuntime(true)
  const result = trial(engine, { scene: 15, steps: 300, seed: 495, cut: 'ifm', tdt: true, grip: 'feedback' })
  globalThis.gc()
  const status = readFileSync('/proc/self/status', 'utf8')
  const kb = (key) => Number(status.match(new RegExp('^' + key + ':\\s+(\\d+)', 'm'))[1])
  const size = {
    anonymousKB: kb('RssAnon'),
    swapKB: kb('VmSwap'),
    residentKB: kb('VmRSS'),
    peakKB: kb('VmHWM'),
  }
  // Ensure measurements cover the live graph.
  assert.equal(engine.graph.links.byteLength, 102252788)
  console.log(JSON.stringify({ result, size }))
} else {
  function run(mode) {
    return JSON.parse(
      execFileSync(process.execPath, ['--expose-gc', name, '--measure'], {
        encoding: 'utf8',
        env: { ...process.env, CYBER_CNS_MMAP: mode },
      }),
    )
  }
  const ordinary = run('0')
  const mapped = run('1')
  assert.deepEqual(mapped.result, ordinary.result)
  assert.ok(ordinary.result.animals[0].cns.spikes > 0)
  console.log(
    'Identical 300-frame run',
    ordinary.result.poseDigest,
    ordinary.result.animals[0].cns.spikes,
    'spikes',
  )
  for (const [key, m] of Object.entries({ ordinary, mapped })) {
    console.log(key, 'KiB', m.size, 'anonymous and swapped KiB', m.size.anonymousKB + m.size.swapKB)
  }
}
