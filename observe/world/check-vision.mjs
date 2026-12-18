// Match both delayed-onset tests to their original, continuous records,
// check every displayed frame, and compare the full-rate streams up to
// the intervention. A later takeoff is an observation, not a test fixture.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { finePoses } from '../subframes.mjs'
const root = new URL('../../', import.meta.url)
const read = (p) => readFile(new URL(p, root))
const json = async (p) => JSON.parse(await read('results/world/' + p + '.json'))
const hash = (b) => createHash('sha256').update(b).digest('hex')
const html = (await read('docs/vision.html')).toString()
const head = 'window.stored='
const start = html.indexOf(head)
assert.ok(start > 0)
const data = JSON.parse(html.slice(start + head.length, html.indexOf('</script>', start)))
assert.equal(data.type, 'vision')
const reference = await json('edge')
let prefix
for (const name of ['static', 'l2', 'second']) {
  const record = await json('vision-' + name)
  const { window: w, seed, scene, tdt, grip, steps, animals, stimulus } = record
  const parent = reference.rows.find((r) => r.seed === seed && r.perturbation === 'continue')
  assert.equal(seed, name === 'second' ? 470086119 : 4064653977)
  assert.equal(w.prefix, parent.before)
  assert.equal(w.pairedThrough, 6000)
  assert.equal(record.adaptAfterTick, name === 'static' ? null : 6000)
  assert.ok(tdt && scene === 4 && steps === 7500 && grip === 'feedback' && !record.cut)
  assert.deepEqual(stimulus, [])
  if (name === 'static') assert.equal(record.poseDigest, parent.through75)
  console.log(
    seed,
    name,
    'later departures',
    animals[0].flights.filter((f) => f.start > w.pairedThrough).map((f) => f.start / 100),
    'inversion',
    animals[0].invertedTicks,
  )
  if (name === 'second') continue
  const s = data.series[name]
  assert.equal(w.left, s.offset)
  assert.equal(s.pairedThrough, w.pairedThrough)
  assert.equal(s.ticks, w.right - w.left)
  assert.equal(s.subframes, 20)
  assert.equal(seed, s.seed)
  assert.deepEqual(s.bouts, animals[0].flights)
  const [line, ...rows] = (await read('results/world/vision-' + name + '-tdt.csv'))
    .toString()
    .trim()
    .split('\n')
  const header = line.split(',')
  assert.equal(s.width, header.length)
  const pos = header.indexOf('q0')
  assert.equal(s.width - pos, 109)
  assert.equal(rows.length, s.ticks)
  const bytes = gunzipSync(Buffer.from(s.poses, 'base64'))
  const values = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  assert.equal(values.length, s.ticks * s.width)
  const bin = await read('docs/recordings/' + s.file)
  assert.equal(hash(bin), s.digest)
  const fine = finePoses(gunzipSync(bin), 109, s.ticks * 20)
  const shared = hash(fine.subarray(0, (w.pairedThrough - w.left) * 20 * 109))
  assert.equal(shared, prefix ?? shared)
  prefix = shared
  const h = createHash('sha256')
  for (const [i, row] of rows.entries()) {
    const frame = Float32Array.from(row.split(',').map(Number))
    const at = (k) => frame[header.indexOf(k)]
    const tick = w.left + 1 + i
    assert.ok(frame.every(Number.isFinite))
    assert.equal(frame[0], tick)
    assert.deepEqual(frame, values.subarray(i * s.width, (i + 1) * s.width))
    const q = frame.subarray(pos)
    const end = 109 * (i + 1) * 20
    assert.deepEqual(q, fine.subarray(end - 109, end))
    h.update(q)
    const adapted = name === 'l2' && tick > w.pairedThrough
    assert.equal(at('frontAdapt'), +adapted)
    const peak = at('front') * 0.33
    assert.ok(at('frontalInhibition') <= peak + 1e-6)
    if (!adapted) {
      assert.ok(Math.abs(peak - at('frontalInhibition')) < 1e-6)
      assert.equal(at('l2Input') + at('l2Transient'), 0)
    }
    assert.equal(at('confirmedBouts'), s.bouts.filter((b) => b.confirmed <= tick).length)
  }
  assert.equal(h.digest('hex'), w.digest)
}
console.log('Verified 3,400 frames and 68,000 fine poses, matching contact trajectories through 60 seconds.')
