import { archiveSkin } from './archive_skin.mjs'
import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'

import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const dest = new URL('../results/unified/native/sight.json', import.meta.url)
const rows = []
for (const d of [2.1, 4, 12, 7.6])
  for (const yaw of [-0.7, -0.3, 0.3, 0.7]) {
    const cfg = setup('court')
    Object.assign(cfg.flies[0], { x: -d, yaw: -yaw })
    const w = archiveSkin(new Community(cfg))
    for (let j = 0; j < 8; j++) w.step()
    const a = w.flies[0],
      turn = a.yaw + yaw
    rows.push({ d, yaw, visual: a.brain.visual, turn })
    assert.ok(turn * yaw > 0 && a.brain.visual * yaw > 0)
  }
const blocked = setup('rivals')
blocked.boxes = [{ left: -0.1, right: 0.1, bottom: -3, top: 3, height: 8 }]
for (const [i, a] of blocked.flies.entries()) a.x = i ? 1.2 : -1.2
const w = archiveSkin(new Community(blocked))
w.step()
for (const a of w.flies) {
  assert.equal(a.stimulus.pixels.length, 0)
  assert.ok(a.stimulus.front > 0)
  assert.equal(a.stimulus.tricosene, 0)
  assert.equal(a.rival.sum.tactile, 0)
}
const data = { rows }
if (process.argv.includes('--check')) assert.deepEqual(data, JSON.parse(await readFile(dest)))
else await writeFile(dest, JSON.stringify(data, null, 2) + '\n')
console.log(rows.length, 'mirrored turn checks, and occlusion verified')
