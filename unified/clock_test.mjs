import assert from 'node:assert/strict'
import { Record } from './record.mjs'
import { Community } from './world.mjs'
import { day, hour, develop } from './time.mjs'
import { daytime } from '../physiology/sleep.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import { rear } from './rear.mjs'
for (const h of [2, 11.9, 12, 18, 23.99, 28]) {
  const n = new Community({ seed: 340171, brood: [{ x: 0, y: 0, stage: 4 }] })
  n.ms = h * hour * 1000
  n.t = n.ms / 1000
  n.light = daytime(n.t)
  const q = n.brood[0]
  // Test the timestamp at the boundary conditional on successful emergence.
  n.draw = () => 0.2
  develop(n, q.span)
  const a = n.flies[0]
  assert.equal(a.age, 0)
  assert.equal(a.sleep.oldLight, n.light)
  assert.ok(Math.abs(a.sleep.phase - (n.t % day)) < 1e-6)
  n.step()
  assert.ok(Math.abs(a.sleep.phase - (n.t % day)) < 1e-6)
}
console.log('Eclosion preserves phase across light boundaries')
if (!process.argv.includes('--clock-only')) {
  const dest = new URL('../results/unified/lineage.json', import.meta.url)
  const lineage = JSON.parse(await readFile(dest))
  assert.ok(lineage.complete)
  const updated = rear(lineage.eggs)
  for (const [i, row] of updated.entries()) {
    assert.deepEqual(row.transitions, lineage.eggs[i].transitions)
    assert.equal(row.stage, lineage.eggs[i].stage)
    const rec = new Record(i ? 'founders' + (i + 1) : 'founders')
    while (!rec.frame.live && !rec.frame.done) rec.next()
    assert.equal(rec.w.brood[0].stage, row.stage)
    if (row.child) {
      assert.equal(rec.w.t, row.birthTime)
      assert.equal(rec.frame.flies[0].pose.sex, row.child.sex)
      for (let k = 0; k < 3000; k++) rec.next()
      const a = rec.frame.flies[0]
      assert.deepEqual(
        [a.food, a.water, a.air, a.alive],
        [row.child.food, row.child.water, row.child.air, row.child.alive],
      )
      assert.equal(Math.hypot(a.pose.x - row.egg.x, a.pose.y - row.egg.y), row.child.distance)
    }
  }
  if (process.argv.includes('--refresh-child')) {
    lineage.eggs = updated
    await writeFile(dest, JSON.stringify(lineage, null, 2) + '\n')
  } else assert.deepEqual(updated, lineage.eggs)
  console.log(
    'Verified natural egg development and post-eclosion trajectories',
    updated.map((r) => r.stage),
  )
}
