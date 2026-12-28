import test from 'node:test'
import assert from 'node:assert/strict'
import { scene } from '../survival3/layout.mjs'
import { living, prepare, presets } from '../integrated/room_catalog.mjs'
import { presets as earlier } from '../integrated/scenes.mjs'
import { guides } from '../observe/community/guide.mjs'
test('every former release and its unmodified physical conditions are present', () => {
  assert.equal(earlier.length, 54)
  assert.equal(new Set(presets.map(([k]) => k)).size, 59)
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
