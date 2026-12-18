// Diagnose the first large transient tilt found in the 20-scene check.
// Both agents see the original room. Only the mechanical contact mask of
// the canopy changes. This is a nonphysical control, never used in the UI.
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'
import { protocols } from './protocols.mjs'
import { roof } from './solver.mjs'
const folder = new URL('../../results/world/', import.meta.url)
const adaptive = !process.argv.includes('--static')
const file = new URL(adaptive ? 'canopy.json' : 'canopy-static.json', folder)
const read = async (p) => JSON.parse(await readFile(p))
const protocol = {
  ...protocols.find((e) => e.trial === 'scene-13'),
  tdt: true,
  grip: 'feedback',
  frontAdapt: adaptive,
}
const degrees = 180 / Math.PI
const round = (v) => +v.toFixed(6)
const columns = [
  'tick',
  'xMm',
  'yMm',
  'heightMm',
  'minInclinationDeg',
  'maxInclinationDeg',
  'rollAtMaxDeg',
  'pitchAtMaxDeg',
  'frontalInhibition',
  'foot',
  'front',
  'wingDrive',
  'verticalMicroN',
]
function run(engine, contact) {
  const frames = [],
    events = [],
    digests = []
  const r = trial(
    engine,
    protocol,
    (w, t) => {
      const a = w.flies[0],
        p = a.physical
      digests.push(createHash('sha256').update(Float32Array.from(p.pose)).digest('hex'))
      let highest = -1,
        low = 181,
        roll,
        pitch
      for (let j = 0; j < 20; j++) {
        const k = j * engine.G.nq
        const [q, i, v, h] = p.micro.subarray(k + 3, k + 7)
        const norm = q * q + i * i + v * v + h * h
        const up = 1 - (2 * (i * i + v * v)) / norm
        const tilt = degrees * Math.acos(Math.max(-1, Math.min(1, up)))
        if (tilt > highest) {
          highest = tilt
          roll = degrees * Math.atan2(2 * (q * i + v * h), norm - 2 * (i * i + v * v))
          pitch = degrees * Math.asin(Math.max(-1, Math.min(1, (2 * (q * v - i * h)) / norm)))
        }
        low = Math.min(low, tilt)
      }
      frames.push(
        [
          t,
          a.x,
          a.y,
          p.thZ,
          low,
          highest,
          roll,
          pitch,
          a.brain.environment.flight.frontalInhibition,
          p.stimulus.foot,
          p.stimulus.front,
          a.body.stroke,
          p.airForce[2],
        ].map(round),
      )
    },
    {
      setup: (w) => {
        const solver = w.rig.solver
        const { m, fixed, extra } = solver
        assert.equal(fixed, 5)
        assert.equal(extra, fixed)
        assert.ok(Math.abs(m.geom_pos[fixed * 3 + 2] * 10 - roof - 1) < 1e-6)
        assert.ok(m.geom_contype[fixed] || m.geom_conaffinity[fixed])
        if (!contact) m.geom_contype[fixed] = m.geom_conaffinity[fixed] = 0
        // Reuse the contact already inspected by the solver. Do not
        // materialise a second set of MuJoCo contact wrappers per substep.
        solver.onCanopy = (time, part, wing, overlapMm) => {
          events.push({ seconds: round(time), part, wing, overlapMm: round(overlapMm) })
        }
      },
    },
  )
  return {
    contact,
    frames,
    events,
    digests,
    poseDigest: r.poseDigest,
    animal: r.animals[0],
    environment: r.environment,
  }
}
async function check(data) {
  assert.deepEqual(data.columns, columns)
  assert.deepEqual(data.protocol, protocol)
  const [closed, transparent] = data.rows
  assert.ok(closed.contact && !transparent.contact)
  assert.deepEqual(closed.environment, transparent.environment)
  const original = (await read(new URL(adaptive ? 'contrast-primary.json' : 'twitch.json', folder))).find(
    (r) => r.trial === protocol.trial,
  )
  assert.equal(closed.poseDigest, original.poseDigest)
  assert.deepEqual(closed.animal, original.animals[0])
  assert.equal(transparent.events.length, 0)
  for (const row of data.rows) {
    assert.equal(row.frames.length, protocol.steps)
    assert.ok(
      row.frames.every((f, i) => f.length === columns.length && f[0] === i + 1 && f.every(Number.isFinite)),
    )
    assert.equal(row.digests.length, protocol.steps)
  }
  const first = closed.events.at(0)?.seconds
  const diff = closed.digests.findIndex((d, i) => d !== transparent.digests[i])
  if (first !== undefined && diff >= 0) assert.ok((diff + 1) / 100 + 1e-6 >= first)
  for (const row of data.rows) {
    const idx = columns.indexOf('maxInclinationDeg')
    const peak = row.frames.slice(0, 120).reduce((a, r) => (a[idx] > r[idx] ? a : r))
    console.log(
      'Canopy',
      row.contact,
      'contacts',
      row.events.length,
      'first',
      row.events[0]?.seconds,
      'peak in first 1.2 s',
      peak[idx],
      peak[0] / 100,
      'first different frame',
      diff < 0 ? null : diff + 1,
    )
  }
}
if (process.argv.includes('--check')) await check(await read(file))
else {
  const engine = await loadRuntime(true)
  const data = { protocol, columns, rows: [true, false].map((contact) => run(engine, contact)) }
  await check(data)
  await writeFile(file, JSON.stringify(data) + '\n')
}
