// Compare paired visual presentations. Reuse a single display buffer and
// one T4/T5/LPi preparation; no behavioural measurements or targets here.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, openSync, closeSync, readSync } from 'node:fs'
import { Local, TerminalLobe, boundary } from './terminal.mjs'
import { Motion, anatomy } from './motion.mjs'
import { Velocity } from './velocity.mjs'
import units from './measure.json' with { type: 'json' }
import assert from 'node:assert/strict'
const out = new URL('../results/unified/radial/retina.json', import.meta.url)
const n = anatomy.left.length
const check = process.argv.includes('--check')
const expected = check ? JSON.parse(readFileSync(out)) : null
const runAll = !check || process.argv.includes('--all')
const fd = openSync(process.argv[2], 'r'),
  buf = Buffer.alloc(n * 450 * 4),
  hash = createHash('sha256')
const protocols = [
  'assay',
  'part',
  'direct',
  'noTlink',
  'noLlink',
  'neither',
  'raw',
  'noFeedback',
  'PVLP024',
  'blank',
  'restore',
  'initial',
]
function run(index) {
  const m = new Motion(),
    l = new Local(),
    legacy = new Velocity()
  const arms = protocols.map((k) => ({
    k,
    stage: new TerminalLobe(k === 'part'),
    input: new Float64Array(126),
    calcium: 0,
    peak: 0,
    time: 0,
    gain: 0,
    cut:
      k === 'noFeedback'
        ? { noSelf: true, noBack: true }
        : k === 'neither'
          ? { noLlink: true, noTlink: true }
          : k === 'direct'
            ? { noLlink: true, noTlink: true, noSelf: true, noBack: true }
            : { [k]: true },
  }))
  const response = {}
  for (let j = 0; j < 450; j++) {
    const frame = new Float32Array(buf.buffer, buf.byteOffset + j * 4 * n, n)
    m.step(frame)
    l.step(frame, m)
    legacy.step(frame)
    for (const arm of arms) {
      const { k, stage, input, cut } = arm
      const raw = k === 'raw'
      const unit = raw ? units.raw : k === 'direct' || k === 'neither' ? units.alone : units.lc4
      l.read(input, raw ? { t: 1, l: 1 } : units, cut)
      if (k === 'blank') input.fill(0)
      stage.step(input, unit, cut)
      const z = (k === 'initial' ? legacy.sum[0] : stage.sum[0]) / boundary
      arm.calcium += -Math.expm1(-0.01 / 0.36) * (z - arm.calcium)
      if (arm.calcium > arm.peak) {
        arm.peak = arm.calcium
        arm.time = j * 10
      }
      arm.gain = Math.max(arm.gain, z)
      if (j === 299) arm.end = z
      if (j === 449) arm.tail = z
    }
  }
  for (const { k, peak, time, gain, end, tail } of arms) {
    assert.ok(Number.isFinite(peak + time + gain + end + tail))
    response[k] = [peak, time, gain, end, tail].map((x) => Number(x.toFixed(9)) + 0)
  }
  assert.equal(response.blank[0], 0)
  assert.deepEqual(response.assay, response.restore)
  if (index === 32) for (const v of Object.values(response)) assert.equal(v[0], 0)
  return response
}
const records = []
for (let i = 0; i < 33; i++) {
  assert.equal(readSync(fd, buf, 0, buf.length), buf.length)
  hash.update(buf)
  if (runAll || [6, 18, 30, 32].includes(i)) {
    const r = run(i)
    records.push(r)
    if (check) assert.deepEqual(r, expected.records[i])
    console.log(i, r.initial[0], r.assay[0], r.part[0], r.assay[3], r.initial[3])
  }
}
closeSync(fd)
const digest = hash.digest('hex')
assert.equal(digest, 'f1e1a39f9d98ae04f4125097191960731d5faa5f803df4f7ff2dbe165badd1a4')
if (!check)
  writeFileSync(
    out,
    JSON.stringify({ digest, columns: ['indicator', 'peakMs', 'activity', 'at3s', 'at4.5s'], records }) +
      '\n',
  )
