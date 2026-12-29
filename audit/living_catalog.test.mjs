import test from 'node:test'
import assert from 'node:assert/strict'
import { scene } from '../survival3/layout.mjs'
import { living, prepare, presets, initialCatalog, approaches } from '../integrated/room_catalog.mjs'
import { presets as earlier } from '../integrated/scenes.mjs'
import { guides } from '../observe/community/guide.mjs'
test('every former release and its unmodified physical conditions are present', () => {
  assert.equal(earlier.length, 54)
  assert.equal(new Set(initialCatalog.map(([k]) => k)).size, 60)
  assert.equal(initialCatalog.length, 60)
  assert.deepEqual(presets.slice(0, 60), initialCatalog)
  assert.equal(presets.length, 63)
  assert.equal(new Set(presets.map(([k]) => k)).size, 63)
  for (const [id, , config] of earlier) assert.deepEqual(prepare(id), config)
  for (const [id] of presets) {
    const entry = guides.get(id)
    assert.ok(entry && entry.question && entry.observe && entry.criterion, id)
    for (const k of entry.compare)
      assert.ok(
        presets.some(([code]) => code === k),
        k,
      )
  }
})
test('five chamber releases exactly match independently generated survival protocol', () => {
  const expected = {
    life: 'normal',
    lifeNoFood: 'noFood',
    lifeNoWater: 'noWater',
    lifeSweet: 'sweetOnly',
    lifeShared: 'shared',
  }
  assert.equal(living.length, Object.keys(expected).length)
  for (const [id, arm] of Object.entries(expected)) {
    const cfg = prepare(id)
    assert.deepEqual(cfg, scene(1, 1, arm), id)
    cfg.food[0].amount = 123456
    cfg.flies[0].x = 888
    assert.deepEqual(prepare(id), scene(1, 1, arm))
  }
})

test('fast loom changes only the axial speed, preserving the two original comparisons', () => {
  const slow = prepare('loom')
  const fast = prepare('loomFast')
  const still = prepare('loomStill')
  assert.ok(slow.disks[0].v < 0)
  assert.equal(fast.disks[0].v, slow.disks[0].v * 2)
  assert.equal(still.disks[0].v, 0)
  fast.disks[0].v = slow.disks[0].v
  assert.deepEqual(fast, slow)
  assert.notDeepEqual(fast, prepare('loomFast'))
})

test('second approach changes only light or a mechanical stop, leaving every earlier condition intact', async () => {
  const { diskLab } = await import('../radial/disk.mjs')
  assert.equal(approaches.length, 3)
  for (const [key] of approaches) {
    const copy = diskLab({ rv: 20 })
    const disk = diskLab({ rv: 40, el: 0, light: key === 'landShade' ? 0 : 2 }).disks[0]
    disk.x -= disk.v
    if (key === 'landStop') disk.stop += disk.x + disk.v * 0.9 - disk.r
    copy.disks.push(disk)
    assert.deepEqual(prepare(key), copy)
  }
})
