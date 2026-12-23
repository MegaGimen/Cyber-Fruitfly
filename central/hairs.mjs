// Replay all registrations on precisely the trajectory from the clearance
// measurement. Geometry does not write to the brain or allocate any fluid.
import { graph } from '../unified/native_node.mjs'
import { Observation } from './record.mjs'
import { build, placeMouth, ends } from '../labella/placement.mjs'
import { Whiskers, models, labels, counts, maskCount } from '../bristle/tips.mjs'
import { shape, pointTriangle } from '../meniscus/cap.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const area = new URL('../results/unified/central/', import.meta.url).pathname
const path = area + 'shafts.json',
  tmp = process.env.CYBER_HAIRS ?? path + '.partial'
const check = process.argv.includes('--check')
const previous = JSON.parse(readFileSync(area + 'gap.json'))
const saved = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const write = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(p + '.tmp', p)
}
function sweep(ref) {
  const { key, prefix, digest } = ref
  const t = new Observation(key),
    w = t.w
  const rig = build()
  const recent = createHash('sha256')
  const contacts = models.map((spec) => ({
    spec,
    perSide: [0, 1].map((h) => ({
      nearest: Infinity,
      at: null,
      below: 0,
      hit: [0, 0, 0],
      possible: [0, 0, 0],
      first: [null, null, null],
      peak: [0, 0, 0],
    })),
    touch: [],
  }))
  const instruments = models.map((v) => new Whiskers(v))
  const placement = []
  for (let frame = 0; frame < 80; frame++) {
    const stamp = t.frame.flies[0].pose
    const food = { ...w.food[0] },
      cap = shape(food)
    const ctr = { x: food.x, y: food.y, z: cap.z }
    t.next()
    if (t.end <= prefix) recent.update(JSON.stringify(t.frame))
    const a = w.flies[0]
    assert.equal(graph.links, a.central.port.cns.graph.links)
    placeMouth(a.jaw.last?.pose ?? stamp, rig)
    placement.push([
      food.amount,
      ...ends.flatMap(({ name }) => {
        const { x: v, q } = rig[name]
        return [v.x, v.y, v.z, q.x, q.y, q.z, q.w]
      }),
    ])
    const time = w.ms - 10
    assert.equal(ref.frames[frame][0], time)
    for (let h = 0; h < 2; h++) {
      const p = rig.sides[h].points
      const gap =
        1000 *
        (Math.sqrt(Math.min(...ends[h].triangles.map(([i, j, k]) => pointTriangle(p[i], p[j], p[k], ctr)))) -
          cap.r)
      assert.equal(+gap.toFixed(4), ref.frames[frame][1 + 2 * h])
    }
    for (const [j, v] of instruments.entries()) {
      const r = contacts[j],
        { masks, possible, below, nearest } = v.sample(rig, [food])
      if (masks.some(Boolean)) r.touch.push([time, ...masks])
      for (let h = 0; h < 2; h++) {
        const q = r.perSide[h]
        assert.equal(masks[h] & possible[h], masks[h])
        assert.equal(masks[h] & below[h], 0)
        const mm = nearest[h] * 1000
        if (mm < q.nearest) {
          q.nearest = mm
          q.at = time
        }
        q.below += maskCount(below[h])
        const allowed = counts(possible[h])
        for (const [k, n] of counts(masks[h]).entries()) {
          q.hit[k] += n
          q.peak[k] = Math.max(q.peak[k], n)
          q.possible[k] += allowed[k]
          if (n) q.first[k] ??= time
        }
      }
    }
  }
  assert.equal(recent.digest('hex'), digest)
  for (const item of contacts) for (const x of item.perSide) x.nearest = +x.nearest.toFixed(6)
  return { key, prefix, digest, placement, contacts }
}
for (const [j, q] of previous.entries()) {
  let row = saved[j]
  if (!row || (check && (j < 2 || process.argv.includes('--all')))) {
    const r = sweep(q)
    if (check) assert.deepEqual(r, row)
    else {
      row = r
      saved.push(r)
      write(tmp)
    }
  }
  assert.equal(row.key, q.key)
  const t = row.contacts
  console.log(
    row.key,
    'possible/hit',
    t.filter((z) => z.perSide.some((v) => v.possible.some(Boolean))).length,
    t.filter((z) => z.touch.length).length,
    'nearest',
    Math.min(...t.flatMap((z) => z.perSide.map((v) => v.nearest))),
  )
  globalThis.gc?.()
}
assert.equal(saved.length, 8)
if (!check) write(path)
