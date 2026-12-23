// Passive re-run of the same scenes. A geometric envelope, never a touch
// command. The sphere outside the liquid cap can only reduce this bound.
import { graph } from '../unified/native_node.mjs'
import { Observation } from './record.mjs'
import { build, placeMouth, ends } from '../labella/placement.mjs'
import { pointTriangle, shape } from '../meniscus/cap.mjs'
import { contacts } from '../labella/wet.mjs'
import { additional } from '../meniscus/scenes.mjs'
import measured from '../results/unified/bristle/hairs.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
const floor = measured.figure1.S.um
const ceiling = measured.figure1.L.um
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const d = new URL('../results/unified/central/', import.meta.url).pathname
const path = d + 'gap.json'
const src = existsSync(d + 'releases.json') ? d + 'releases.json' : process.env.CYBER_SHARED_SOURCE
const reference = JSON.parse(readFileSync(src))
const tmp = process.env.CYBER_GAP ?? path + '.partial'
const stored = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(stored) + '\n')
  renameSync(p + '.tmp', p)
}
function record(key) {
  const primary = reference.find((t) => t.key === key)
  assert.ok(primary)
  const h = createHash('sha256')
  const room = new Observation(key),
    w = room.w
  const lobe = build()
  const frames = []
  const dist = [0, 1].map(() => ({ best: Infinity, ms: null, S: 0, L: 0, skin: 0, wet: null, below: 0 }))
  const sensory = []
  for (let step = 0; step < 80; step++) {
    const before = room.frame.flies[0].pose
    const food = { ...w.food[0] }
    const cap = shape(food)
    const target = { x: food.x, y: food.y, z: cap.z }
    room.next()
    if (room.end <= primary.ticks) h.update(JSON.stringify(room.frame))
    const a = w.flies[0],
      time = w.ms - 10
    const q = a.jaw.last
    const model = placeMouth(q?.pose ?? before, lobe)
    const hit = contacts(model, [food])
    assert.deepEqual(hit, q?.hit ?? [-1, -1])
    const frame = [time]
    for (const [l, side] of model.sides.entries()) {
      const b = dist[l],
        p = side.points
      let d2 = Infinity
      for (const [i, j, k] of ends[l].triangles) d2 = Math.min(d2, pointTriangle(p[i], p[j], p[k], target))
      const gap = (Math.sqrt(d2) - cap.r) * 1000
      if (gap < b.best) {
        b.best = gap
        b.ms = time
      }
      if (gap <= floor) b.S++
      if (gap <= ceiling) b.L++
      if (hit[l] >= 0) {
        b.skin++
        b.wet ??= time
        assert.ok(gap <= 1e-5)
      }
      if (side.low < 0) b.below++
      if (side.low >= 0) assert.equal(gap < 0, hit[l] >= 0)
      frame.push(+gap.toFixed(4), +side.low.toFixed(7))
    }
    const p = a.palate.primary
    const currents = p.counts
    sensory.push([
      time,
      ...a.palate.legs.slice(0, 10),
      currents.LgAG2,
      currents.LB3a,
      currents.LB3b + currents.LB3c,
      currents.MN9,
      currents.MN6,
      currents.MN7,
    ])
    frames.push(frame)
  }
  const digest = h.digest('hex')
  assert.equal(digest, primary.frames)
  assert.equal(w.flies[0].central.port.cns.graph.links, graph.links)
  return { key, digest, prefix: primary.ticks, frames, dist, sensory }
}
let j = 0
for (const [key] of additional) {
  if (pilot && !['dropHalf', 'dropSip', 'dropTaste'].includes(key)) continue
  let t = stored[j]
  if (!t || check) {
    const z = record(key)
    if (check) assert.deepEqual(t, z)
    else {
      t = z
      stored.push(t)
      if (!pilot) save(tmp)
    }
  }
  assert.equal(t.key, key)
  console.log(
    j++,
    key,
    t.dist.map((q) => [+q.best.toFixed(2), q.ms, q.skin, q.S, q.L]),
  )
  globalThis.gc?.()
}
assert.equal(j, stored.length)
if (!check && !pilot) save(path)
