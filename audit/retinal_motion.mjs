// Held-body visual preparation. Same column weights and LC10a time
// constants as the running animal, with a uniform unmodulated TuTu input.
import {
  fieldGeometry,
  decay,
  alphaLC,
  sampleMotion,
  freshVisual,
  fieldCount,
} from '../thirst_circuit/retinal_motion.mjs'
import { anatomy } from '../radial/motion.mjs'
import { locations } from '../radial/stimulus.mjs'
import { side, clip, mean } from '../motor/connect.mjs'
import reference from '../results/unified/optic/tuning.json' with { type: 'json' }
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { max, min, abs, sqrt, ceil, floor } = Math
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const out = process.argv.indexOf('--out')
assert.ok(out >= 2)
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'integrated', 'unified'),
  scope:
    'No behavioral data or output involved. The 100 deg/s right-eye calcium table determined three global surround parameters. Slower stimuli and the opposite eye test transfer but are not unseen animals. Peak locations and failures are separate from correlation.',
  columns: anatomy.left.length,
  cells: fieldCount,
  complete: false,
  comparisons: {},
  responses: {},
}
const field = Array.from({ length: fieldCount }, (_, i) => fieldGeometry(i))
const frame = (width, height, speed, t, offset = 0) => [speed * t * 0.01 - 55 - offset, width / 2, height / 2]
// The signed linear spatial sum of unsigned ray changes itself decays
// exponentially between silhouette transitions. An impulse inserts the new
// rising edge and removes its residual when the trailing edge passes.
function peak(row, width, height, speed, direction, shift = 0) {
  const step = speed * 0.01
  const size = 1 + ceil((110 + width) / step)
  const terms = new Float64Array(size + 1)
  for (const [, weight, h, v] of row) {
    if (abs(v) > height * 0.5) continue
    const x = h * direction
    const a = max(0, ceil((55 + shift + x) / step)),
      b = min(size - 1, floor((55 + shift + x + width) / step))
    if (a > b) continue
    terms[a] += weight
    terms[b + 1] += weight * (1 - 2 * decay ** (b - a + 1))
  }
  let q = 0,
    y = 0,
    largest = 0
  for (let i = 0; i < size; i++) {
    q = decay * q + terms[i]
    y += alphaLC * (clip(q) - y)
    largest = max(largest, y)
  }
  return largest
}
function byStep(i, width, height, speed) {
  const row = field[i]
  const pixels = new Float64Array(anatomy.left.length).fill(1)
  const x = freshVisual()
  sampleMotion(x, pixels)
  let a = 0,
    p = 0
  for (let t = 0; t < 1 + ceil((110 + width) / (speed * 0.01)); t++) {
    const [center, w, h] = frame(width, height, speed, t, width / 2)
    for (const [j, , u, v] of row) pixels[j] = +(abs(v) > h || abs(u - center) > w)
    const signal = sampleMotion(x, pixels)[i]
    a += alphaLC * (signal - a)
    p = max(p, a)
  }
  return p
}
function ranks(x) {
  return x.map((z) => x.reduce((a, v) => a + (v < z ? 1 : v === z ? 0.5 : 0), 0.5))
}
function rho(a, b) {
  const l = ranks(a),
    r = ranks(b)
  const m = mean(l),
    n = mean(r)
  const dot = (p, q) => p.reduce((s, v, j) => s + v * q[j], 0)
  const x = l.map((z) => z - m),
    y = r.map((z) => z - n)
  return dot(x, y) / sqrt(dot(x, x) * dot(y, y))
}
function compare(key, eye, direction) {
  const { degrees, speed, normalized } = reference[key]
  const fields = field.filter((_, i) => side.lc[i] === eye)
  const raw = degrees.map((h) => degrees.map((w) => mean(fields.map((row) => peak(row, w, h, speed, direction)))))
  const largest = max(...raw.flat())
  const calc = raw.flat().map((x) => x / largest),
    target = normalized.flat()
  const index = calc.indexOf(1),
    n = degrees.length
  return {
    key,
    eye,
    direction,
    units: fields.length,
    peakResponse: largest,
    bestDimensions: [degrees[index % n], degrees[floor(index / n)]],
    rankCorrelation: rho(calc, target),
    rmse: sqrt(mean(calc.map((v, j) => (v - target[j]) ** 2))),
    raw,
  }
}
function scene(kind, az) {
  const x = freshVisual()
  const p = new Float64Array(anatomy.left.length).fill(1)
  const field = p.map((_, i) =>
    kind === 'texture'
      ? 0.7 + 0.3 * Math.sin(19 * anatomy.rays[3 * i])
      : kind === 'bright' || kind === 'night'
        ? 0
        : 1,
  )
  if (kind === 'fixed') {
    const distance = locations(az, 0, anatomy.rays)
    for (let i = 0; i < p.length; i++) field[i] = +(distance[i] >= 8)
  }
  sampleMotion(x, field)
  let high = [0, 0],
    late = 0,
    early = 0
  for (let t = 0; t < 75; t++) {
    const theta = az + (t < 20 ? t - 10 : 10)
    const dist = locations(theta, 0, anatomy.rays)
    const other = kind === 'both' ? locations(-theta, 0, anatomy.rays) : null
    for (let i = 0; i < dist.length; i++) {
      const a = (Math.atan2(anatomy.rays[3 * i + 1], anatomy.rays[3 * i]) * 180) / Math.PI
      const bar = kind === 'bar' && abs(a - theta) < 8
      const dark = bar || dist[i] < 8 || (other && other[i] < 8)
      p[i] =
        kind === 'flash'
          ? 0
          : ['fixed', 'blank', 'night'].includes(kind)
            ? field[i]
            : dark
              ? +(kind === 'bright')
              : field[i]
    }
    const v = sampleMotion(x, p, { LC10a: kind === 'cut', blind: kind === 'blind' })
    const s = [0, 0]
    for (let j = 0; j < v.length; j++) s[side.lc[j]] += v[j]
    high = high.map((n, i) => max(n, s[i]))
    if (t < 20) early = max(early, ...s)
    else if (t >= 70) late = max(late, ...s)
  }
  return { kind, az, high, early, late }
}
for (const key of ['fast', 'slow'])
  for (const eye of [0, 1])
    for (const direction of [-1, 1]) {
      const r = compare(key, eye, direction)
      report.comparisons[key + eye + 'x' + direction] = r
      console.log(key, eye, direction, r.rankCorrelation.toFixed(3), r.bestDimensions, r.rmse.toFixed(3))
    }
const diffs = []
for (const [j, w, h, s] of [
  [0, 15, 9, 100],
  [216, 4.5, 9, 50],
  [110, 45, 30, 100],
]) {
  const a = peak(field[j], w, h, s, 1),
    b = byStep(j, w, h, s)
  diffs.push(abs(a - b))
}
report.maxKernelError = max(...diffs)
const A = report.responses
for (const [k, m, c] of [
  ['bright', 'bright', 45],
  ['both', 'both', 45],
  ['fixed', 'fixed', 45],
  ['blank', 'blank', 45],
  ['night', 'night', 45],
  ['bar', 'bar', 45],
  ['texture', 'texture', 45],
  ['left', 'intact', 45],
  ['right', 'intact', -45],
  ['cut', 'cut', 45],
  ['blind', 'blind', -45],
  ['flash', 'flash', 0],
  ['restore', 'intact', 45],
])
  A[k] = scene(m, c)
report.checks = {
  consistent: report.maxKernelError < 1e-10,
  bilateral: A.both.high.every((v) => v > 0),
  static: A.fixed.early === 0 && A.blank.early === 0 && A.night.early === 0,
  polarity: A.bright.early > 0 && A.left.early > 0,
  brightDarkSymmetric: abs(A.bright.early - A.left.early) < 1e-10,
  patternedField: A.texture.early > A.texture.late,
  barSuppression: A.bar.early < A.left.early,
  turns: A.left.high[0] > A.left.high[1] && A.right.high[0] < A.right.high[1],
  dark: A.cut.early === 0 && A.blind.early === 0 && A.flash.early === 0,
  steady: A.left.late < 0.05 * A.left.early && A.right.late < 0.05 * A.right.early,
  restore: JSON.stringify(A.left) === JSON.stringify(A.restore),
  positiveBothSpeeds: Object.values(report.comparisons).every((z) => z.rankCorrelation > 0),
  noLargeMaxima: Object.values(report.comparisons).every((z) => max(...z.bestDimensions) < 30),
}
report.phenotype = {
  measuredMaxima: Object.values(report.comparisons).every((z) => {
    const ref = reference[z.key],
      x = ref.degrees.indexOf(z.bestDimensions[0]),
      y = ref.degrees.indexOf(z.bestDimensions[1])
    return ref.normalized[y][x] === 1
  }),
}
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
report.complete = true
writeFileSync(process.argv[out + 1], JSON.stringify(report, null, 2) + '\n')
console.log(report.checks, report.phenotype, report.maxKernelError)
if (!report.allPassed) process.exitCode = 1
