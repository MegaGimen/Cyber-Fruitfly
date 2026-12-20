import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { ScreenRecord } from '../observe/screens/engine.mjs'
import { loadRuntime } from '../observe/world/node.mjs'
import { condition, settings, horizon, substeps } from '../observe/screens/config.mjs'
const paired = process.argv.includes('--pairs')
const fresh = JSON.parse(await readFile(new URL('../results/life/new-phases.json', import.meta.url)))
const full = paired || process.argv.includes('--full')
const brief = process.argv.includes('--quick')
const root = new URL('../results/life/', import.meta.url)
const data = JSON.parse(await readFile(new URL('motion-validation.json', root)))
const rt = await loadRuntime(false)
assert.deepEqual(data.optics, settings)
assert.throws(() => condition({ seed: 8 }))
assert.throws(() => condition({ side: 0 }))
assert.throws(() => condition({ phase: -1 }))
const reverse = full ? JSON.parse(await readFile(new URL('counter-phase.json', root))) : null
const equal = (x, y, label) => assert.ok(Math.abs(x - y) < 0.000006, [label, x, y])
async function one(gen) {
  const spec = condition(gen)
  const { seed, side, phase, form, arm } = spec
  const held = fresh.cases.some((q) => q.seed === seed)
  const reference = held ? fresh : phase === 0 ? data : reverse
  const expected = reference?.rows.find(
    (q) =>
      q.arm === arm &&
      q.side === side &&
      q.seed === seed &&
      q.form === form &&
      (!held || q.phase === spec.initial),
  )
  if (form === 'moving' && (phase === 0 || full)) assert.ok(expected)
  const a = new ScreenRecord(rt, spec)
  try {
    const initial = a.read()
    assert.equal(initial.position, 0)
    assert.equal(initial.end, 0)
    assert.equal(initial.frame.flies[0].pose.qpos.length, rt.G.nq)
    const end = full ? 640 : brief ? 10 : 23
    for (let k = 1; k <= end; k++) {
      a.step(substeps)
      const v = a.read(),
        f = v.frame,
        b = v.body
      assert.equal(v.position, k * 20)
      assert.equal(f.ms, k * 10)
      assert.equal(f.boxes.length, +(form !== 'empty'))
      assert.equal(v.end, v.position)
      assert.ok(Number.isFinite(b.up) && Number.isFinite(b.water) && Number.isFinite(b.swallowed))
      if (k % 5 === 0 && expected) {
        const point = expected.history[k / 5 - 1]
        assert.equal(point[0], k)
        for (const [i, z] of [
          [1, b.x],
          [2, b.y],
          [3, b.torso],
          [4, b.up],
        ])
          equal(z, point[i], i)
        equal(b.swallowed, point.at(-1), 'nL')
        equal(f.boxes[0].bottom, point[held || phase ? 6 : 16], 'lower')
        equal(f.boxes[0].top, point[held || phase ? 7 : 17], 'upper')
        assert.equal(+b.touch, point[held || phase ? 5 : 14])
        if (!held && !phase) {
          equal(b.lplc ?? 0, point[8], 'LPLC1')
          equal(b.lc16 ?? 0, point[11], 'LC16')
          equal((b.mdnL + b.mdnR) * 0.5, point[12], 'MDN')
        }
      }
      if (k === 5 || k % 70 === 0) {
        const live = a.w.t
        a.step(-1)
        const before = a.read()
        assert.equal(before.position, k * 20 - 1)
        assert.equal(before.frame.ms, k * 10 - 0.5)
        assert.equal(before.neuralTime, (k - 1) * 0.01)
        const fine = a.w.flies[0].physical.micro
        const nq = rt.G.nq
        assert.deepEqual(before.frame.flies[0].pose.qpos, fine.slice(18 * nq, 19 * nq))
        a.step(1)
        assert.deepEqual(a.read(), v)
        a.seek(0)
        assert.deepEqual(a.read().body, initial.body)
        assert.deepEqual(a.read().frame, initial.frame)
        a.seek(v.end)
        assert.equal(a.w.t, live)
        assert.deepEqual(a.read(), v)
      }
    }
    const z = a.read()
    if (full) {
      assert.equal(z.position, horizon)
      assert.equal(z.done, true)
      a.step(20)
      assert.deepEqual(a.read(), z)
      if (expected) {
        for (const [name, k] of Object.entries({
          first: 'firstBump',
          clear: 'cleared',
          lips: 'lips',
          sip: 'sip',
        }))
          assert.equal(z.events[name] ?? null, expected[k], name)
        assert.equal(z.body.visits, expected.contacts)
        equal(z.body.hits * 0.01, expected.hitTime, 'touched')
        equal(z.body.swallowed, expected.intake, 'intake')
      }
    }
    assert.equal(z.poseBytes, (1 + end * 20) * rt.G.nq * 4)
    console.log(seed, phase, form, arm, z.position, z.body.visits, z.events, z.poseBytes)
  } finally {
    a.dispose()
  }
}
if (paired) {
  for (const arm of ['intact', 'prior', 'occluded']) await one({ seed: 136147, phase: 2, arm })
  for (const arm of ['intact', 'occluded']) await one({ seed: 89179, phase: 0, arm })
} else await one({})
if (!paired && !brief) {
  if (full) {
    for (const arm of ['intact', 'prior', 'occluded']) await one({ phase: 2, arm })
  } else {
    await one({ arm: 'occluded' })
    await one({ form: 'high', side: -1 })
    await one({ form: 'empty' })
  }
}
