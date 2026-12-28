// Recording preparation for the two GFs. No access to motor phenotypes.
// Scale one voltage at the equator, and predict both off-axis conditions.
import { Motion, anatomy } from '../radial/motion.mjs'
import { Converging } from '../radial/active.mjs'
import { blur } from '../radial/camera.mjs'
import { locations } from '../radial/stimulus.mjs'
import { ChemicalRelay } from '../radial/velocity.mjs'
import { project, vector, side, mean, settle } from '../motor/connect.mjs'
import units from '../radial/unit.json' with { type: 'json' }
import experiment from './gf_observations.json' with { type: 'json' }
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const { min, max, abs } = Math
const arg = process.argv.indexOf('--out')
assert.ok(arg >= 2)
const output = process.argv[arg + 1]
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const model = experiment.electrophysiology
const at = process.argv.indexOf('--pitch')
const pitch = at < 0 ? 0 : Number(process.argv[at + 1])
assert.ok([-20, 0, 20].includes(pitch))
function positions(azimuth, elevation) {
  if (pitch === 0) return locations(azimuth, elevation, anatomy.rays)
  // The experimental screen may be rotated, not the animal's brain.
  // The 20 degree pitch comes from the 2023 azimuth experiment.
  const rad = Math.PI / 180
  const a = azimuth * rad,
    e = elevation * rad,
    t = pitch * rad
  const x = Math.cos(e) * Math.cos(a),
    y = Math.cos(e) * Math.sin(a),
    z = Math.sin(e)
  return locations(
    Math.atan2(y, Math.cos(t) * x + Math.sin(t) * z) / rad,
    Math.asin(Math.cos(t) * z - Math.sin(t) * x) / rad,
    anatomy.rays,
  )
}
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git(
    'status',
    '--porcelain',
    '--',
    'radial',
    'motor',
    'audit/gf_elevation.mjs',
    'audit/gf_observations.json',
  ),
  doi: experiment.doi,
  pitch,
  pitchSource: '10.1038/s41586-022-05562-8',
  pitchScope:
    'Protocol sensitivity. Exact apparatus pitch of the newer study is unresolved. No tilt is applied in the live model.',
  transientScope:
    'Exploratory signed first-order adaptation at the electrode. Fit a single time constant and scale only from equatorial peak and integral. Keep untransformed and rectified controls. No effect on flight or firing thresholds.',
  scope:
    'Measured GF depolarization only. The paper gives 3 disks, 0 to 30 deg at 500 deg/s, but does not specify every azimuth. Treat the original 32.5, 45, 57.5 and 70 degree rig azimuths separately and include triplets. Standard 10 ms integration, ideal uniform white dome. No walking, pose or action labels. The observed means in mV and mV ms are five-fly aggregates.',
  columns: 'ms LC4 LPLC2 relay recurrent total',
  data: [],
  complete: false,
}
function cellResponse(azimuths, elevation, eye, dark = true) {
  const m = new Motion(),
    c = new Converging(m),
    r = new ChemicalRelay()
  const x = new Float64Array(anatomy.left.length),
    image = new Float64Array(x.length)
  const distances = azimuths.map((a) => positions(a, elevation))
  const angles = x.map((_, i) => min(...distances.map((d) => d[i])))
  const current = vector('loom'),
    lc = vector('gf'),
    lp = vector('gf'),
    indirect = vector('gf'),
    via = vector('gf'),
    drive = vector('gfDrive'),
    d = vector('gfDrive')
  const id = Array.from(side.gf).indexOf(eye)
  const cut = {}
  const samples = []
  // The constant white field is an exact resting fixed point under prime.
  blur(x.fill(1), image)
  m.prime(image)
  c.prime(image)
  for (let k = 0; k <= model.windowMS / 10; k++) {
    const radius = min(k * 0.01 * model.speedDegSec, model.maximumDiameterDeg) * 0.5
    for (let i = 0; i < x.length; i++) x[i] = dark && angles[i] < radius ? 0 : 1
    blur(x, image)
    m.step(image, cut)
    c.step(image, cut)
    current.fill(0)
    c.project(current)
    project['loom>gf'](current, lc.fill(0))
    current.fill(0)
    for (let j = 0; j < anatomy.map.length; j++) current[anatomy.map[j]] = min(1, m.out[j] / units.peak)
    project['loom>gf'](current, lp.fill(0))
    c.project(current)
    r.add(current, indirect.fill(0), cut)
    project['loom>gfDrive'](current, d.fill(0), 1 / 130)
    settle(drive, d, 0.61, 1)
    project['gfDrive>gf'](drive, via.fill(0), 1 / 5400)
    const u = lc[id] / 5200,
      v = lp[id] / 5200
    samples.push([k * 10, u, v, indirect[id], via[id], u + v + indirect[id] + via[id]])
  }
  return samples
}
const actual = model.data.map((v) => v.peakMV.mean)
const dA = model.data.map((v) => v.integralMVMS.mean)
function metrics(values) {
  return {
    peak: max(...values),
    area: values.reduce((t, n, i) => t + n * (i === 0 || i === values.length - 1 ? 5 : 10), 0),
  }
}
function predict(results, index) {
  const measured = results.map((rows) =>
    metrics(rows.map((row) => (Array.isArray(index) ? index.reduce((t, i) => t + row[i], 0) : row[index]))),
  )
  const scale = actual[1] / measured[1].peak
  if (!Number.isFinite(scale) || scale <= 0) return { missing: true }
  const prediction = measured.map((v) => v.peak * scale),
    area = measured.map((v) => v.area * scale)
  return {
    scale,
    prediction,
    area,
    absoluteError: prediction.map((n, j) => abs(n - actual[j])),
    monotone: prediction[2] > prediction[1] && prediction[1] > prediction[0],
  }
}
function transient(series, rectified) {
  const response = (rows, tau) => {
    let baseline = 0
    const alpha = -Math.expm1(-10 / tau)
    return metrics(
      rows.map((r) => {
        const v = r[5] - baseline
        baseline += alpha * v
        return rectified ? max(0, v) : v
      }),
    )
  }
  let best = Infinity,
    scale,
    tauMS
  for (let n = 1; n <= 2500; n++) {
    const { peak, area } = response(series[1], n / 10)
    const err = abs(area / peak - dA[1] / actual[1])
    if (err < best) {
      best = err
      scale = actual[1] / peak
      tauMS = n / 10
    }
  }
  const stats = series.map((rows) => response(rows, tauMS))
  const peaks = stats.map((q) => scale * q.peak)
  const integrals = stats.map((q) => scale * q.area)
  const onAxisRatioGapMS = best
  const withinOneSD = stats.map(
    (q, i) =>
      abs(peaks[i] - actual[i]) <= model.data[i].peakMV.sd &&
      abs(integrals[i] - dA[i]) <= model.data[i].integralMVMS.sd,
  )
  return { scale, tauMS, peaks, integrals, onAxisRatioGapMS, withinOneSD }
}
for (const [key, layout] of Object.entries({
  triplet: [
    [32.5, 45, 57.5],
    [45, 57.5, 70],
  ],
  single: [[32.5], [45], [57.5], [70]],
  lateral: [[60, 90, 120]],
})) {
  const series = []
  for (const { elevation } of model.data) {
    const trials = []
    for (const centres of layout)
      for (const sign of [-1, 1]) {
        const az = centres.map((t) => t * sign)
        const samples = cellResponse(az, elevation, sign > 0 ? 0 : 1)
        assert.ok(samples.every((row) => row.every(Number.isFinite)))
        trials.push({ az, samples })
      }
    const averages = trials[0].samples.map((row, i) => row.map((_, j) => mean(trials.map((v) => v.samples[i][j]))))
    series.push(averages)
    report.data.push({ key, elevation, trials, averages })
  }
  report[key] = {
    layout,
    observed: actual,
    observedArea: dA,
    base: predict(series, 5),
    signed: transient(series, false),
    rectified: transient(series, true),
    direct: predict(series, [1, 2]),
    onlyLC4: predict(series, 1),
    onlyLPLC2: predict(series, 2),
  }
  console.log(
    key,
    'base',
    report[key].base.prediction,
    'LC4',
    report[key].onlyLC4.prediction,
    'LPLC2',
    report[key].onlyLPLC2.prediction,
  )
}
const blank = cellResponse([32.5, 45, 57.5], 0, 0, false)
report.checks = {
  zero: blank.every((v) => v.slice(1).every((x) => abs(x) < 1e-10)),
  orderedVoltage: report.triplet.base.monotone,
  offAxisWithinSampleSD: [0, 2].every((i) => report.triplet.base.absoluteError[i] <= model.data[i].peakMV.sd),
  orderedArea:
    report.triplet.base.area[2] > report.triplet.base.area[1] &&
    report.triplet.base.area[1] > report.triplet.base.area[0],
  pulseArea: report.triplet.base.area.every((n, i) => abs(n - dA[i]) <= model.data[i].integralMVMS.sd),
}
report.complete = true
report.allPassed = Object.values(report.checks).every(Boolean)
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
if (!report.allPassed) process.exitCode = 1
