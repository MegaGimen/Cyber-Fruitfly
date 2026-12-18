// Validate the 75 s continuation independently of the 12 s clip. The
// extended run is free movement from the original standing conditions.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { createInterface } from 'node:readline'
import { createGunzip, gunzipSync } from 'node:zlib'
import { readPoses, finePoses } from '../subframes.mjs'

const root = new URL('../../', import.meta.url)
const read = async (p) => readFile(new URL(p, root))
const json = async (key) => JSON.parse(await read('results/world/' + key + '.json'))
const sha = () => createHash('sha256')
const extended = await json('hall-long')
const demo = await json('hall-power')
const study = (await json('extended-chamber')).rows[0]
assert.equal(extended.poseDigest, study.poseDigest)
assert.deepEqual(extended.animals, study.animals)
assert.equal(study.through12, demo.poseDigest)
assert.equal(extended.steps, 7500)
assert.equal(extended.frontAdapt, true)
assert.equal(extended.habitat, 'bands')
assert.equal(extended.cut, 'slowPAM')
assert.ok(extended.prelimit && extended.tdt)
assert.deepEqual(extended.stimulus, [])
const html = (await read('docs/long.html')).toString()
const head = 'window.stored='
const offset = html.indexOf(head)
assert.ok(offset > 0)
const data = JSON.parse(html.slice(offset + head.length, html.indexOf('</script>', offset)))
assert.equal(data.type, 'long')
const s = data.series.power
assert.equal(s.ticks, 7500)
assert.equal(s.subframes, 20)
assert.equal(s.width, 143)
assert.equal(s.file, 'hall-long.bin')
assert.deepEqual(s.bouts, extended.animals[0].flights)
const bytes = gunzipSync(Buffer.from(s.poses, 'base64'))
const coarse = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
assert.equal(coarse.length, s.ticks * s.width)
const compressed = sha()
const file = createReadStream(new URL('docs/recordings/' + s.file, root))
file.on('data', (block) => compressed.update(block))
const poses = await readPoses(Readable.toWeb(file.pipe(createGunzip())), 109, 150000)
assert.equal(compressed.digest('hex'), s.digest)
const early = finePoses(gunzipSync(await read('docs/recordings/hall-power.bin')), 109, 24000)
assert.deepEqual(poses.subarray(0, early.length), early)
const digest = sha()
const lines = createInterface({
  input: createReadStream(new URL('results/world/hall-long-tdt.csv', root)),
  crlfDelay: Infinity,
})
let row = 0,
  keys
const support = new Uint8Array(s.ticks + 1)
for await (const line of lines) {
  if (!keys) {
    keys = line.split(',')
    assert.equal(keys.length, s.width)
    continue
  }
  const values = Float32Array.from(line.split(',').map(Number))
  assert.ok(values.every(Number.isFinite))
  assert.deepEqual(values, coarse.subarray(row * s.width, (row + 1) * s.width))
  row++
  assert.equal(values[0], row)
  const end = row * 20 * 109
  const full = values.subarray(s.width - 109)
  assert.deepEqual(full, poses.subarray(end - 109, end))
  digest.update(full)
  assert.equal(values[keys.indexOf('confirmedBouts')], s.bouts.filter((e) => e.confirmed <= row).length)
  support[row] = values[keys.indexOf('support')]
}
assert.equal(row, 7500)
assert.equal(digest.digest('hex'), extended.poseDigest)
const pauses = []
for (let j = 1; j < s.bouts.length; j++) {
  const start = s.bouts[j - 1].last + 1,
    end = s.bouts[j].start
  let best = 0,
    span = 0
  for (let k = start; k < end; k++) {
    span = support[k] ? span + 1 : 0
    best = Math.max(best, span)
  }
  pauses.push({ gapS: (end - start) / 100, unbrokenSupportS: best / 100 })
}
console.log('Verified 150,000 half-ms poses and 7,500 brain frames; physical support between flights', pauses)
