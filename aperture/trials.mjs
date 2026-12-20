import { createHash } from 'node:crypto'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { attach, benchMean } from './channels.mjs'
import { release, columns, settings } from '../motion/life.mjs'
import { known, log, channels, source as basis } from '../steering/trial.mjs'
import { installDrive } from '../steering/transfer.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { reference } from '../steering/field.mjs'
const r = (x) => +x.toFixed(6) || 0
const sha = () => createHash('sha256')
export const label = 'cyber-fly-optical-axis-v1/'
export const novel = [1, 2, 3].map((k) =>
  sha()
    .update(label + k)
    .digest()
    .readUInt32BE(),
)
export const state = 'LT51_L LT51_R LC33_L LC33_R LLPC1_L LLPC1_R'.split(' ')
export const plans = {
  initial: ['intact', 'old', 'plus', 'minus', 'darkAdapt', 'occluded', 'silent'],
  held: ['intact', 'occluded', 'deafferent', 'silent', 'seven', 'prior', 'old'],
}
export const parameters = {
  old: { old: true },
  plus: { shift: 1 },
  minus: { shift: -1 },
  darkAdapt: { width: 9.65 },
}
export async function source() {
  const parent = await basis()
  const h = sha().update(parent)
  for (const k of ['PROTOCOL.md', 'geometry.json', 'axes.mjs', 'image.mjs', 'channels.mjs', 'trials.mjs']) {
    h.update(k).update(await readFile(new URL(k, import.meta.url)))
  }
  return h.digest('hex')
}
export function choose(w, q) {
  const arm = q.arm
  if (arm === 'prior') return w
  if (arm === 'seven') return installDrive(w)
  return attach(
    w,
    parameters[arm],
    { disconnect: arm === 'silent' },
    arm === 'occluded' || arm === 'maskedAbsent',
  )
}
export function one(q, run = choose) {
  const reads = [],
    activity = []
  const row = release(q, 'floor', (w) => {
    run(w, q)
    return (curr) => {
      const a = curr.flies[0],
        b = a.brain,
        s = a.stimulus,
        c = b.channels
      if (!c) return
      assert.equal(c.hold, null)
      assert.equal(c.elapsedMS, curr.ms)
      const z = [
        curr.ms,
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
      const mean = benchMean(c)
      assert.ok(z.length === channels.length && z.every(Number.isFinite) && mean.every(Number.isFinite))
      if (q.arm === 'silent') assert.equal(c.lightDrive, 0)
      if (q.arm === 'occluded' || q.form === 'empty') assert.ok(mean.every((x) => x === 0))
      reads.push(z.map(r))
      activity.push(mean.map(r))
    }
  })
  return { ...row, reads, activity }
}
export function make(held) {
  const mode = held ? 'held' : 'initial',
    ids = held ? novel : known
  return ids.flatMap((seed) =>
    [1, -1].map((side) => {
      const cases = ['high', 'wide'].flatMap((form) => plans[mode].map((arm) => ({ seed, side, form, arm })))
      for (const arm of ['absent', 'maskedAbsent']) cases.push({ seed, side, form: 'empty', arm })
      return { seed, side, cases }
    }),
  )
}
export async function save(path, meta, exec = one) {
  const rows = []
  if (process.argv.includes('--resume')) {
    try {
      const { rows: previous, ...cmp } = JSON.parse(await readFile(path))
      assert.deepEqual(cmp, meta)
      assert.ok(previous.length <= meta.cases.length)
      rows.push(...previous)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const q of meta.cases.slice(rows.length)) {
    const x = exec(q)
    if (q.arm === 'maskedAbsent') {
      assert.equal(rows.at(-1).arm, 'absent')
      for (const k of ['points', 'clips', 'reads', 'final', 'activity'])
        assert.deepEqual(x[k], rows.at(-1)[k])
    }
    rows.push(x)
    await writeFile(path.pathname + '.part', JSON.stringify({ ...meta, rows }) + '\n')
    await rename(path.pathname + '.part', path)
    log(rows.length, x)
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const held = process.argv.includes('--held')
  const folder = new URL('../results/life/aperture-' + (held ? 'held' : 'initial') + '/', import.meta.url)
  await mkdir(folder, { recursive: true })
  assert.deepEqual(await seal(), lock)
  const meta = {
    source: await source(),
    label,
    held,
    model: lock.tag,
    settings,
    columns,
    reference,
    channels,
    state,
    parameters,
  }
  for (const group of make(held)) {
    const path = new URL(group.seed + (group.side > 0 ? '-L' : '-R') + '.json', folder)
    await save(path, { ...meta, ...group })
  }
}
