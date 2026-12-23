import { assay } from './assay.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../results/unified/meniscus/', import.meta.url).pathname
const pilot = process.argv.includes('--pilot'),
  check = process.argv.includes('--check'),
  more = process.argv.includes('--new'),
  block = process.argv.includes('--ablate')
const sweep = process.argv.includes('--sizes'),
  probe = process.argv.includes('--offsets')
assert.ok(+sweep + +probe + +block + +more <= 1)
const dest =
  root + (sweep ? 'sizes' : probe ? 'offsets' : block ? 'cut' : more ? 'fresh' : 'approach') + '.json'
const tmp = process.env.CYBER_DROP ?? dest + '.partial'
const data = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (f) => {
  writeFileSync(f + '.tmp', JSON.stringify(data) + '\n')
  renameSync(f + '.tmp', f)
}
const normal = () =>
  [4119, 105821, 271723, 891211].flatMap((seed) =>
    [1, 0.2].flatMap((volume) =>
      ['sugar', 'water'].flatMap((kind) =>
        [1.5, 3, 6, 12].map((distance) => ({
          seed,
          kind,
          distance,
          volume,
          offset: distance === 12 ? 1 : 0,
          yaw: 0,
        })),
      ),
    ),
  )
const design = normal()
const seal = (plan) =>
  createHash('sha256')
    .update('cyber-drop-study-01/' + plan)
    .digest()
if (more) {
  design.length = 0
  for (let i = 0; i < 24; i++) {
    const bytes = seal(i)
    const p = {
      seed: bytes.readUInt32LE(0),
      distance: i < 12 ? 3 : 6,
      offset: (bytes[4] / 255 - 0.5) * 2,
      yaw: ((bytes[5] / 255 - 0.5) * Math.PI) / 3,
    }
    for (const kind of ['water', 'sugar']) design.push({ ...p, kind, volume: 1 })
  }
}
if (block) {
  design.length = 0
  const before = JSON.parse(readFileSync(root + 'approach.json'))
  for (const q of before)
    if (q.intake > 0) {
      for (const cut of ['steady', 'foot', 'mouth', 'MN9', 'pinned', 'flat', 'restore'])
        design.push({ ...q.params, cut })
    }
}
if (sweep) {
  design.length = 0
  for (let i = 2; i <= 10; i++)
    for (const kind of ['sugar', 'water'])
      design.push({ seed: 4119, kind, distance: 3, offset: 0, yaw: 0, volume: i / 10 })
}
if (probe) {
  design.length = 0
  for (let i = 0; i < 12; i++) {
    const bytes = seal('offset/' + i)
    const base = {
      seed: bytes.readUInt32LE(0),
      distance: i < 6 ? 3 : 6,
      offset: (bytes[4] / 255 - 0.5) * 2,
      yaw: ((bytes[5] / 255 - 0.5) * Math.PI) / 3,
    }
    for (const kind of ['water', 'sugar'])
      for (const volume of [0.5, 1]) design.push({ ...base, kind, volume })
  }
}
let i = 0
for (const plan of design) {
  if (pilot && (![1.5, 3].includes(plan.distance) || plan.seed !== 4119)) continue
  let entry = data[i]
  if (!entry || (check && (i < 4 || process.argv.includes('--all')))) {
    assert.ok(!check || entry)
    const r = assay(plan, { pilot })
    if (entry) assert.deepEqual(r, entry)
    else {
      data.push(r)
      entry = r
    }
  }
  assert.deepEqual(plan, entry.params)
  if (plan.cut === 'restore') assert.equal(entry.digest, data[i - 6].digest)
  console.log(
    i,
    plan.kind,
    plan.distance,
    plan.volume,
    plan.cut ?? 'initial',
    entry.before.join(','),
    entry.first.foot,
    entry.first.contact,
    entry.first.MN9,
    entry.first.draw,
    entry.first.swallow,
    entry.intake.toFixed(4),
    entry.bad,
    entry.closest?.toFixed(4),
    entry.surfaces.first.any,
    entry.surfaces.frames.any,
    entry.surfaces.preBody.toFixed(4),
    JSON.stringify(entry.surfaces.first),
  )
  i++
  if (!pilot && !check) save(tmp)
}
assert.equal(i, data.length)
if (!pilot && !check) save(dest)
