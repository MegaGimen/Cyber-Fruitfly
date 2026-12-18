// Half-millisecond orientation diagnostics for every chamber scene. Run both
// visual models. Do not infer a full roll from a negative dorsal projection.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { protocols, durations } from './protocols.mjs'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'

const root = new URL('../../results/world/', import.meta.url)
const read = async (path) => JSON.parse(await readFile(path))
const save = (path, data) => writeFile(path, JSON.stringify(data, null, 2) + '\n')
const file = new URL('tilt.json', root)
const all = protocols.filter((p) => p.trial.startsWith('scene-'))
assert.equal(all.length, durations.length)
const cases = all.flatMap((p) => [
  { ...p, tdt: true, grip: 'feedback' },
  { ...p, tdt: true, grip: 'feedback', frontAdapt: true },
])
const label = (s) => s.trial + (s.frontAdapt ? '-l2' : '-static')
const init = () => ({
  peakTilt: -1,
  peakTick: null,
  firstBelow: null,
  lastBelow: null,
  count: 0,
  maxRun: 0,
  run: 0,
  nearDown: 0,
  episodes: [],
  coarseBelow: 0,
})
const deg = 180 / Math.PI
const bound = (x) => Math.max(-1, Math.min(1, x))
function measure(runtime, spec) {
  const subjects = []
  const step = runtime.G.nq
  const result = trial(runtime, spec, (w, tick) => {
    for (const [id, a] of w.flies.entries()) {
      const p = a.physical
      const log = (subjects[id] ??= init())
      const micro = p.micro
      assert.equal(micro.length, 20 * step)
      for (let j = 0; j < 20; j++) {
        const k = (tick - 1) * 20 + j + 1,
          base = j * step
        const q = micro[base + 3],
          i = micro[base + 4],
          v = micro[base + 5],
          h = micro[base + 6]
        const norm = q * q + i * i + v * v + h * h
        assert.ok(Math.abs(norm - 1) < 1e-5)
        const up = bound(1 - (2 * (i * i + v * v)) / norm)
        const angle = deg * Math.acos(up)
        if (angle > log.peakTilt) {
          log.peakTilt = angle
          log.peakTick = k
          log.atPeak = {
            xMm: micro[base] * 10,
            yMm: micro[base + 1] * 10,
            zMm: micro[base + 2] * 10,
            up,
            rollDeg: Math.atan2(2 * (q * i + v * h), norm - 2 * (i * i + v * v)) * deg,
            pitchDeg: Math.asin(bound((2 * (q * v - i * h)) / norm)) * deg,
            rimDuring10ms: p.rim > 0,
            supportDuring10ms: !!p.support,
            maxWingIndentThroughBinMm: p.wingDepth,
            pressureDuring10ms: Math.max(...p.dorsal),
          }
        }
        if (up < 0) {
          if (!log.run) log.episodes.push({ start: k, last: k })
          log.episodes.at(-1).last = k
          log.firstBelow ??= k
          log.lastBelow = k
          log.count++
          log.maxRun = Math.max(log.maxRun, ++log.run)
          if (angle >= 170) log.nearDown++
        } else log.run = 0
        if (j === 19) {
          // Engine-derived orientation is computed from the last integration
          // substep. Its sampling point can precede this final pose slightly.
          log.coarseBelow += +(p.up < 0)
        }
      }
    }
  })
  const perFly = subjects.map(({ run, ...s }, index) => ({
    ...s,
    tenMsInverted: result.animals[index].invertedTicks,
    ending: result.animals[index].endUprightCos,
  }))
  return {
    trial: spec.trial,
    seed: spec.seed,
    scene: spec.scene,
    steps: spec.steps,
    frontAdapt: !!spec.frontAdapt,
    poseDigest: result.poseDigest,
    subjects: JSON.parse(JSON.stringify(perFly, (k, v) => (typeof v === 'number' ? +v.toFixed(7) : v))),
  }
}
function checkOne(r, spec) {
  for (const k of ['trial', 'seed', 'scene', 'steps']) assert.equal(r[k], spec[k])
  assert.equal(r.frontAdapt, !!spec.frontAdapt)
  assert.ok(r.subjects.length === 1 || r.subjects.length === 2)
  for (const u of r.subjects) {
    assert.ok(u.peakTilt >= 0 && u.peakTilt <= 180 && u.peakTick > 0 && u.peakTick <= 20 * r.steps)
    assert.equal(u.coarseBelow, u.tenMsInverted)
    assert.equal(
      u.episodes.reduce((n, e) => n + e.last - e.start + 1, 0),
      u.count,
    )
    assert.equal(Math.max(0, ...u.episodes.map((e) => e.last - e.start + 1)), u.maxRun)
    assert.equal(u.firstBelow, u.episodes.at(0)?.start ?? null)
    assert.equal(u.lastBelow, u.episodes.at(-1)?.last ?? null)
    assert.ok(u.nearDown <= u.count)
  }
}
async function check(rows) {
  assert.equal(rows.length, cases.length)
  const base = await read(new URL('twitch.json', root))
  const alt = await read(new URL('contrast-primary.json', root))
  for (const [i, r] of rows.entries()) {
    checkOne(r, cases[i])
    const match = (r.frontAdapt ? alt : base).find((v) => v.trial === r.trial)
    assert.equal(match.poseDigest, r.poseDigest)
    assert.equal(match.animals.length, r.subjects.length)
    r.subjects.forEach((s, j) => assert.equal(s.tenMsInverted, match.animals[j].invertedTicks))
  }
  for (const adapt of [false, true]) {
    const v = rows.filter((r) => r.frontAdapt === adapt).flatMap((r) => r.subjects)
    console.log(
      adapt ? 'L2' : 'static',
      v.length,
      'subjects; time with dorsal axis below horizon',
      v.reduce((s, a) => s + a.count, 0) * 0.5,
      'ms; peak',
      Math.max(...v.map((a) => a.peakTilt)),
      'degrees',
    )
  }
}
if (process.argv.includes('--check')) await check(await read(file))
else if (process.argv.includes('--list')) console.log(cases.map(label).join(' '))
else {
  const d = process.env.TRIAL_DIR
  const collect = process.argv.includes('--collect')
  const subset = process.argv.slice(2).filter((x) => !x.startsWith('--'))
  if (d) await mkdir(d, { recursive: true })
  if (subset.length) assert.ok(d && !collect)
  const rows = []
  let runtime
  for (const test of subset.length ? subset.map((k) => cases.find((s) => label(s) === k)) : cases) {
    assert.ok(test)
    const path = d && resolve(d, label(test) + '.json')
    let r
    if (d && (process.argv.includes('--resume') || collect)) {
      try {
        r = await read(path)
      } catch (e) {
        if (e.code !== 'ENOENT' || collect) throw e
      }
    }
    if (!r) {
      assert.ok(!collect)
      runtime ??= await loadRuntime(true)
      r = measure(runtime, test)
      if (path) await save(path, r)
    }
    checkOne(r, test)
    console.log(
      label(test),
      r.subjects.map((s) => s.peakTilt.toFixed(2)),
      r.subjects.map((s) => s.count * 0.5),
      'ms below',
    )
    rows.push(r)
  }
  if (!subset.length) {
    await check(rows)
    await save(file, rows)
  }
}
