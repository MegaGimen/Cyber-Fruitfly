// The viewer and the experimental assay are re-integrated separately.
// Verify all 109 coordinates, each 10 ms readout, and every fine endpoint.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { finePoses } from '../subframes.mjs'
const root = new URL('../../', import.meta.url)
const read = (p) => readFile(new URL(p, root))
const json = async (name) => JSON.parse(await read('results/world/' + name + '.json'))
const sha = (b) => createHash('sha256').update(b).digest('hex')
const html = (await read('docs/hall.html')).toString()
const start = html.indexOf('window.stored=')
assert.ok(start > 0)
const playback = JSON.parse(html.slice(start + 'window.stored='.length, html.indexOf('</script>', start)))
assert.equal(playback.type, 'hall')
const reference = await json('transmission')
const entries = [
  ['power', 'modulated', true, 'slowPAM'],
  ['combined', 'modulated', false, 'slowPAM'],
  ['disabled', 'noDNa10', true, 'slowPAMnoDNa10'],
  ['ordinary', 'ordinary', true, 'intact'],
]
for (const [id, state, prelimit, cut] of entries) {
  const s = playback.series[id]
  const name = 'hall-' + id
  const test = await json(name)
  const matched = reference.rows.find(
    (r) => r.seed === 495 && r.habitat === 'bands' && r.prelimit === prelimit && r.state === state,
  )
  assert.equal(s.seed, 495)
  assert.equal(test.seed, s.seed)
  assert.equal(s.condition, cut)
  assert.equal(s.condition, test.cut ?? 'intact')
  assert.equal(s.prelimit, prelimit)
  assert.equal(s.habitat, 'bands')
  assert.equal(test.prelimit, prelimit)
  assert.equal(test.habitat, s.habitat)
  assert.equal(s.ticks, 1200)
  assert.equal(s.subframes, 20)
  assert.ok(test.frontAdapt && test.tdt && test.grip === 'feedback')
  assert.equal(test.poseDigest, matched.poseDigest)
  assert.deepEqual(test.animals, matched.animals)
  assert.deepEqual(s.bouts, test.animals[0].flights)
  const [labels, ...records] = (await read('results/world/' + name + '-tdt.csv'))
    .toString()
    .trim()
    .split('\n')
  const keys = labels.split(',')
  assert.equal(records.length, s.ticks)
  assert.equal(keys.length, s.width)
  assert.equal(s.width, 109 + 34)
  const raw = gunzipSync(Buffer.from(s.poses, 'base64'))
  const coarse = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
  const file = await read('docs/recordings/' + s.file)
  assert.equal(sha(file), s.digest)
  const fine = finePoses(gunzipSync(file), 109, s.ticks * 20)
  const digest = createHash('sha256')
  let first = -1,
    range = 0
  for (const [i, line] of records.entries()) {
    const row = Float32Array.from(line.split(',').map(Number))
    assert.ok(row.every(Number.isFinite))
    assert.equal(row[0], i + 1)
    assert.deepEqual(row, coarse.subarray(i * s.width, (i + 1) * s.width))
    const stop = (i + 1) * 109 * 20
    const q = row.subarray(34)
    assert.deepEqual(q, fine.subarray(stop - 109, stop))
    digest.update(q)
    const val = (key) => row[keys.indexOf(key)]
    if (first === -1 && val('thoraxMm') > 350) first = i
    range = Math.max(range, val('thoraxMm'))
    assert.ok(val('appliedSweep') <= 1.13001 && val('appliedSweep') >= 0)
    if (id === 'ordinary') assert.equal(val('pamOccupancy'), 0)
    if (id === 'disabled') assert.equal(val('DNa10'), 0)
    assert.equal(val('confirmedBouts'), s.bouts.filter((b) => b.confirmed <= i + 1).length)
  }
  assert.equal(s.nearLid, first)
  assert.equal(digest.digest('hex'), test.poseDigest)
  console.log(
    '360 mm chamber replay',
    id,
    '24,000 half-ms poses, peak',
    range.toFixed(2),
    'mm; first near top frame',
    first,
  )
}
