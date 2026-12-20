import { readFile, rename, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { release, columns, settings } from '../motion/life.mjs'
import { installDrive } from './transfer.mjs'
import { reference } from './field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { fileURLToPath } from 'node:url'
const r = (x) => +x.toFixed(6) || 0
const sha = () => createHash('sha256')
const label = 'cyber-fly-steering-v1/'
export const holdout = [1, 2, 3].map((i) =>
  sha()
    .update(label + i)
    .digest()
    .readUInt32BE(),
)
export const known = [148391, 64067, 172933]
export const channels =
  'ms low high transient combined visualTurn steer load brake olf lateral steerGain wind selfTurn motion0 motion1 motion2 motion3 motion4 motion5 motion6'.split(
    ' ',
  )
const lesions = {
  silent: { disconnect: true },
  noLT: { LT51: true },
  noLC: { LC33: true },
  noMotion: { LLPC1: true },
}
export const treatments = ['intact', 'occluded', 'deafferent', 'silent', 'noLT', 'noLC', 'noMotion', 'prior']
export function specification(held) {
  let list = []
  for (const seed of held ? holdout : known)
    for (const side of [1, -1]) {
      for (const form of ['high', 'wide']) {
        for (const arm of held ? treatments : ['intact', 'occluded', 'silent', 'prior'])
          list.push({ seed, side, form, arm })
      }
      for (const arm of ['absent', 'maskedAbsent']) list.push({ seed, side, form: 'empty', arm })
    }
  return list
}
export async function source() {
  const h = sha()
  for (const k of [
    'field.mjs',
    'transfer.mjs',
    'trial.mjs',
    'inputs.json',
    'PROTOCOL.md',
    '../motion/life.mjs',
    '../wake/registration.json',
  ]) {
    h.update(k).update(await readFile(new URL(k, import.meta.url)))
  }
  return h.digest('hex')
}
export function run(q, params = {}) {
  const reads = []
  const row = release(q, 'floor', (w) => {
    if (q.arm !== 'prior') installDrive(w, params, lesions[q.arm] ?? {})
    return (world) => {
      if (q.arm === 'prior') return
      const a = world.flies[0],
        b = a.brain,
        s = a.stimulus,
        c = b.channels
      assert.equal(c.hold, null)
      assert.equal(c.elapsedMS, world.ms)
      assert.equal(s.wallL, Math.max(s.retina[0], s.retina[3], s.retina[5]))
      assert.equal(s.wallR, Math.max(s.retina[1], s.retina[4], s.retina[6]))
      assert.equal(s.front, s.retina[2])
      if (q.arm === 'silent') assert.equal(c.lightDrive, 0)
      const z = [
        world.ms,
        c.low,
        c.high,
        c.delta,
        c.current,
        c.lightDrive,
        b.steer,
        s.foot,
        b.brake,
        b.olf,
        b.turnL - b.turnR,
        b.environment.steerGain,
        b.compass.error,
        s.rotation,
        ...s.retina,
      ]
      assert.ok(z.length === channels.length && z.every(Number.isFinite))
      reads.push(z.map(r))
    }
  })
  return { ...row, reads }
}
export function log(n, x) {
  const z = x.clips[1]
  console.log(
    n,
    x.seed,
    x.side,
    x.form,
    x.arm,
    z.firstBump,
    z.touchMS,
    r(z.shift),
    z.cleared,
    z.sip,
    r(z.swallowed),
    r(x.cpu),
    x.peakKiB,
  )
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const held = process.argv.includes('--held')
  const file = new URL('../results/life/steering-' + (held ? 'held' : 'initial') + '.json', import.meta.url)
  assert.deepEqual(await seal(), lock)
  const meta = {
    source: await source(),
    label,
    held,
    model: lock.tag,
    settings,
    cases: specification(held),
    reference,
    columns,
    channels,
  }
  const rows = []
  if (process.argv.includes('--resume')) {
    try {
      const { rows: past, ...cmp } = JSON.parse(await readFile(file))
      assert.deepEqual(cmp, meta)
      rows.push(...past)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const q of meta.cases.slice(rows.length)) {
    const x = run(q)
    if (q.arm === 'maskedAbsent') {
      assert.equal(rows.at(-1).arm, 'absent')
      for (const k of ['points', 'clips', 'reads', 'final']) assert.deepEqual(x[k], rows.at(-1)[k])
    }
    rows.push(x)
    await writeFile(file.pathname + '.part', JSON.stringify({ ...meta, rows }) + '\n')
    await rename(file.pathname + '.part', file)
    log(rows.length, x)
  }
}
