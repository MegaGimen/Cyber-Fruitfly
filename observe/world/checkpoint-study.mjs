// Run baseline and restore in distinct Node processes. Only one graph lives
// at any point. Keep the files until both digests and all ticks match.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { loadRuntime, createPhysical } from './node.mjs'
import { save, restore } from './checkpoint.mjs'
const specs = [
  [24, 57819, 45],
  [14, 79139, 150],
  [14, 58963, 150],
  [15, 57109, 58],
  [3, 83151, 45],
  [24, 31231, 75, true],
  [4, 31047, 62, true],
]
const url = new URL('../../results/life/checkpoint.json', import.meta.url)
const [mode, dir] = process.argv.slice(2)
if (mode === 'write' || mode === 'read') {
  const rt = await loadRuntime(true)
  const rows = []
  for (const [scene, seed, steps, whole = false] of specs) {
    const file = join(dir, scene + '-' + seed)
    const acquisition = scene === 14 && seed === 58963
    const factory = () =>
      createPhysical(whole ? rt : { ...rt, graph: null }, scene, seed, {
        ...(acquisition
          ? { tdt: true, initialEnergy: 0.32, initialWater: 0.94 }
          : {
              tdt: true,
              frontAdapt: true,
              initialEnergy: scene === 14 ? 0.3 : 0.58,
              env: { windX: -7, gust: 3 },
            }),
        customize(w) {
          if (scene === 14) Object.assign(w.food[0], acquisition ? { x: -2, y: 6 } : { x: -11, y: 0 })
        },
      })
    const start = performance.now()
    let w, buf
    if (mode === 'write') {
      w = factory()
      for (let i = 0; i < steps; i++) w.step()
      buf = save(w)
      await writeFile(file, buf)
    } else {
      buf = await readFile(file)
      w = restore(buf, factory)
    }
    try {
      const m = w.flies[0].brain.memory
      const state = { scene, seed, steps, whole, bytes: buf.length, changed: m?.changed ?? 0, frames: [] }
      for (let k = 0; k < 61; k++) {
        if (k) w.step()
        const digest = createHash('sha256'),
          d = w.rig.solver.d
        for (const x of [d.qpos, d.qvel, d.qacc_warmstart, d.ctrl, d.actuator_force, d.sensordata])
          digest.update(x)
        digest.update(JSON.stringify([w.t, w.seed, w.events, w.food.map((f) => f.amount)]))
        for (const a of w.flies) {
          digest.update(JSON.stringify([a.e, a.vital, a.thermal, a.h, a.sleep, a.digest, a.command]))
          for (const x of [
            a.brain.legs.state,
            a.brain.mouth.motor,
            a.brain.compass.epg,
            a.body.calcium,
            a.endocrine.ipc,
          ])
            digest.update(x)
          assert.equal(a.brain.legs.r.buffer, a.brain.legs.state.buffer)
          if (a.cord) digest.update(a.cord.core.raster())
          if (a.brain.memory) for (const bank of a.brain.memory.mb.g) digest.update(bank)
        }
        state.frames.push(digest.digest('hex'))
      }
      const meta = { ms: performance.now() - start, maxRSSKiB: process.resourceUsage().maxRSS }
      console.log(mode, scene, whole, state.bytes, state.changed, meta.ms.toFixed(0))
      if (mode === 'read') {
        const before = JSON.parse(await readFile(file + '.control'))
        assert.deepEqual(state, before.state)
        rows.push({ ...state, control: before.meta, resume: meta })
      } else await writeFile(file + '.control', JSON.stringify({ state, meta }))
    } finally {
      w.rig.dispose()
    }
    global.gc?.()
  }
  if (mode === 'read')
    await writeFile(
      url,
      JSON.stringify({ node: process.versions.node, mj: rt.mj.mj_versionString(), rows }, null, 2) + '\n',
    )
} else if (mode === '--check') {
  const { rows } = JSON.parse(await readFile(url))
  assert.equal(rows.length, specs.length)
  assert.ok(rows.some((r) => r.changed > 0))
  for (const [i, row] of rows.entries()) {
    const [scene, seed, steps, whole = false] = specs[i]
    assert.deepEqual([row.scene, row.seed, row.steps, row.whole], [scene, seed, steps, whole])
    assert.equal(row.frames.length, 61)
    assert.ok(row.frames.every((x) => /^[0-9a-f]{64}$/.test(x)))
  }
  console.log(
    rows.length,
    'cross-process checkpoints,',
    rows.length * 61,
    'state digests including memory, body and raster',
  )
} else {
  const tmp = await mkdtemp(join(tmpdir(), 'cyber-checkpoint-'))
  try {
    for (const action of ['write', 'read', '--check'])
      execFileSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), action, tmp], {
        stdio: 'inherit',
      })
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}
