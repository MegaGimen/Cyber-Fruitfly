// Match the ordinary UI export against an independently loaded browser
// worker. No numerical equivalence between Chromium and Node is assumed.
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = new URL('../../results/world/', import.meta.url)
const json = async (f) => JSON.parse(await readFile(f))
const dataFile = new URL('browser-front.json', dir)
const frameFile = new URL('chromium-front.csv', dir)
const cols = [
  'tick',
  'xMm',
  'yMm',
  'thoraxMm',
  'upCos',
  'confirmedBouts',
  'spikes',
  'motorSpikes',
  'front',
  'l2Input',
  'l2Transient',
  'frontalInhibition',
  'liftUnconfirmed',
  'airborne',
  'framePoseSHA256',
]
const sha = (b) => createHash('sha256').update(b).digest('hex')
const encode = (frames) => [cols, ...frames].map((frame) => frame.join(',')).join('\n') + '\n'
function check(summary, frames) {
  assert.equal(summary.inputs.seed, 495)
  assert.equal(summary.inputs.reset, 4)
  assert.ok(
    summary.inputs.frontAdapt &&
      summary.inputs.tdt &&
      summary.inputs.whole &&
      summary.inputs.grip === 'feedback',
  )
  assert.equal(frames.length, 1201)
  assert.equal(summary.digest, sha(encode(frames)))
  let counts = 0
  for (const [j, r] of frames.entries()) {
    assert.equal(r.length, cols.length)
    assert.equal(r[0], j)
    assert.ok(r.slice(0, -1).every(Number.isFinite))
    assert.match(r.at(-1), /^[a-f0-9]{64}$/)
    assert.ok(r[6] >= r[7] && r[7] >= 0)
    assert.ok(r[9] >= r[10] - 1e-7)
    assert.ok(r[11] >= 0 && r[11] <= 0.33 * r[8] + 1e-7)
    if (r[5] !== counts) {
      assert.equal(r[5], counts + 1)
      const t = summary.starts[counts]
      assert.ok(j >= t + 4 && t > 0)
      assert.equal(frames[t][12], 1)
      assert.equal(r[13], 1)
      counts++
    }
  }
  assert.ok(counts >= 2)
  assert.equal(counts, summary.starts.length)
  assert.equal(
    frames.reduce((p, r) => p + r[6], 0),
    summary.spikes,
  )
  assert.ok(frames.some((r) => r[8] > 0.2 && r[9] > 0 && r[10] > 0 && r[11] < 0.33 * r[8] - 0.01))
  const { ui } = summary
  const record = frames[ui.tick]
  assert.equal(ui.sha256, record.at(-1))
  assert.equal(ui.spikes, record[6])
  assert.equal(ui.motor, record[7])
  assert.equal(ui.takeoffTicks.length, record[5])
  assert.deepEqual(ui.takeoffTicks, summary.starts.slice(0, ui.takeoffTicks.length))
  for (const [j, v] of ui.front.entries()) assert.ok(Math.abs(v - record[j + 8]) < 1.01e-7)
  console.log(
    'Chromium with L2, 1200 steps, flight starts',
    summary.starts,
    'air ticks',
    summary.airTicks,
    'matching UI and worker at',
    ui.tick,
  )
}
if (process.argv.length === 2 || process.argv.includes('--check')) {
  const summary = await json(dataFile)
  const [header, ...lines] = (await readFile(frameFile, 'utf8')).trim().split('\n')
  assert.deepEqual(header.split(','), cols)
  const frames = lines.map((row) => row.split(',').map((v, j) => (j === cols.length - 1 ? v : Number(v))))
  check(summary, frames)
} else {
  const capture = await json(process.argv[2])
  const item = await json(process.argv[3])
  assert.equal(capture.inputs.seed, item.seed)
  assert.ok(
    item.jump === 'tdt' &&
      item.frontAdapt &&
      item.mode === 'full' &&
      item.grip === 'feedback' &&
      item.condition === 'intact',
  )
  assert.equal(item.pose.qpos.length, 109)
  assert.ok(item.pose.takeoffs >= 2 && item.part === 0)
  const { rows: frames, columns, ...worker } = capture
  assert.deepEqual(columns, cols)
  const pose = item.pose
  const summary = {
    ...worker,
    digest: sha(encode(frames)),
    ui: {
      tick: item.tick,
      sha256: sha(Float32Array.from(pose.qpos)),
      spikes: pose.cns.fired,
      motor: pose.cns.motor,
      takeoffTicks: pose.takeoffTicks,
      front: [pose.frontOccupancy, pose.l2Input, pose.l2Transient, pose.frontalInhibition],
    },
  }
  check(summary, frames)
  await writeFile(frameFile, encode(frames))
  await writeFile(dataFile, JSON.stringify(summary, null, 2) + '\n')
}
