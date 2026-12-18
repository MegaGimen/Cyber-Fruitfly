// The page is a 12 s extract. Its full parent runs are 75 s. Compare the
// full parent digests independently, then each displayed and hidden pose.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { finePoses } from '../subframes.mjs'
const root = new URL('../../', import.meta.url)
const read = (p) => readFile(new URL(p, root))
const json = async (p) => JSON.parse(await read('results/world/' + p + '.json'))
const hash = (b) => createHash('sha256').update(b).digest('hex')
const html = (await read('docs/righting.html')).toString()
const head = 'window.stored='
const start = html.indexOf(head)
assert.ok(start > 0)
const series = JSON.parse(html.slice(start + head.length, html.indexOf('</script>', start))).series
let pairedPrefix, through, prePressure
for (const name of ['feedback', 'basic', 'hind']) {
  const s = series[name]
  const id = 'right-' + name
  const { seed, tdt, grip, cut, scene, steps, animals, window: w, poseDigest } = await json(id)
  assert.equal(seed, 2901033527)
  assert.ok(tdt && scene === 4 && steps === 7500)
  assert.equal(grip, name === 'basic' ? false : 'feedback')
  assert.equal(cut, name === 'hind' ? 'hind15B' : undefined)
  if (name !== 'hind') {
    const repeats = await json((name === 'basic' ? 'baseline/' : '') + 'replication')
    const wanted = repeats.find((r) => r.scene === scene && r.seed === seed)
    assert.equal(wanted.poseDigest, poseDigest)
    assert.deepEqual(wanted.animals, animals)
  }
  assert.equal(s.offset, w.left)
  assert.equal(s.ticks, w.right - w.left)
  assert.equal(s.subframes, 20)
  assert.equal(s.seed, seed)
  assert.equal(s.file, id + '.bin')
  assert.deepEqual(s.bouts, animals[0].flights)
  assert.equal(w.pressureTick, prePressure ?? w.pressureTick)
  prePressure = w.pressureTick
  assert.ok(prePressure !== null)
  assert.equal(w.prefix, pairedPrefix ?? w.prefix)
  pairedPrefix = w.prefix
  const [fields, ...lines] = (await read('results/world/' + id + '-tdt.csv')).toString().trim().split('\n')
  const cols = fields.split(','),
    offset = cols.indexOf('q0')
  assert.equal(cols.length, s.width)
  assert.equal(lines.length, s.ticks)
  assert.equal(s.width - offset, 109)
  const sig = createHash('sha256')
  const bytes = gunzipSync(Buffer.from(s.poses, 'base64'))
  const medium = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  const raw = await read('docs/recordings/' + s.file)
  assert.equal(hash(raw), s.digest)
  const fine = finePoses(gunzipSync(raw), 109, s.ticks * 20)
  let first = null,
    up = 0
  for (const [i, line] of lines.entries()) {
    const values = line.split(',').map(Number)
    const at = (k) => values[cols.indexOf(k)]
    assert.ok(values.every(Number.isFinite))
    assert.equal(values[0], w.left + 1 + i)
    const thisRow = Float32Array.from(values)
    const pos = thisRow.subarray(offset)
    assert.deepEqual(thisRow, medium.subarray(i * s.width, (i + 1) * s.width))
    const end = (i + 1) * 109 * 20
    assert.deepEqual(pos, fine.subarray(end - 109, end))
    sig.update(pos)
    if (at('gripFraction') > 0) first ??= values[0]
    if (name === 'hind') assert.equal(at('hind15B') + at('hindTendon'), 0)
    assert.equal(at('confirmedBouts'), s.bouts.filter((r) => r.confirmed <= values[0]).length)
    if (at('upCos') < 0) up++
  }
  assert.equal(sig.digest('hex'), w.digest)
  assert.ok(up > 0)
  if (name === 'basic') assert.equal(first, null)
  if (name === 'feedback') {
    assert.ok(first > w.left && first <= w.right)
    assert.equal(first, animals[0].traction.firstForce)
    const k = (first - 1 - w.left) * 109 * 20
    through = { k, digest: hash(fine.subarray(0, k)) }
  } else {
    assert.equal(hash(fine.subarray(0, through.k)), through.digest)
  }
  console.log('Righting replay', name, up, 'inverted samples in window, first traction tick', first)
}
