// Save an unedited live trajectory, with all 109 generalised coordinates.
// Used only for measurements and the optional video export.
import { writeFile, rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { appendFileSync } from 'node:fs'
import { PackedPoses } from './pose-stream.mjs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { trial } from '../observe/world/study.mjs'
import { protocols, foodTreatments } from '../observe/world/protocols.mjs'
import { loadRuntime } from '../observe/world/node.mjs'
import assert from 'node:assert/strict'
import { FrontalContrast } from '../motor/front.mjs'

const args = process.argv.slice(2).filter((arg) => arg !== '--tdt')
const tdt = process.argv.includes('--tdt')
const key = args[0] || 'scene-4'
const withdraw = tdt && ['withdraw', 'return'].includes(key)
const righting = tdt && ['right-basic', 'right-feedback', 'right-hind'].includes(key)
const vision = tdt && ['vision-static', 'vision-l2', 'vision-second'].includes(key)
const extended = tdt && key === 'hall-long'
const hall =
  tdt && ['hall-long', 'hall-power', 'hall-combined', 'hall-disabled', 'hall-ordinary'].includes(key)
const secondary = key === 'vision-second'
const change = 6000
const left = vision ? 5800 : righting ? 4800 : 0
const protocol = hall
  ? {
      scene: 4,
      seed: 495,
      steps: extended ? 7500 : 1200,
      tdt: true,
      grip: 'feedback',
      frontAdapt: true,
      habitat: 'bands',
      prelimit: key !== 'hall-combined',
      ...(key === 'hall-ordinary' ? {} : { cut: key === 'hall-disabled' ? 'slowPAMnoDNa10' : 'slowPAM' }),
    }
  : vision
    ? {
        scene: 4,
        seed: secondary ? 470086119 : 4064653977,
        steps: 7500,
        tdt: true,
        grip: 'feedback',
        adaptAfterTick: key === 'vision-static' ? null : change,
      }
    : righting
      ? {
          scene: 4,
          seed: 2901033527,
          steps: 7500,
          tdt: true,
          grip: key === 'right-basic' ? false : 'feedback',
          ...(key === 'right-hind' ? { cut: 'hind15B' } : {}),
        }
      : withdraw || (key === 'continuous' && tdt)
        ? foodTreatments.find((p) => p.name === key)
        : protocols.find((p) => p.trial === key)
if (!protocol) throw Error('Unknown trial ' + key)
const test = { ...protocol, ...(tdt ? { tdt: true } : {}), grip: protocol.grip ?? 'feedback' }
const right = righting ? 6000 : test.steps
const engine = await loadRuntime(true)
const meal = withdraw || (tdt && ['one-sip', 'small-drop', 'continuous'].includes(key))
const fields = [
  'tick',
  'xMm',
  'yMm',
  'thoraxMm',
  'upCos',
  'wingHz',
  'wingL',
  'wingR',
  'speedMmSec',
  'airborne',
  'confirmedBouts',
  'octopamineModel',
  'wingElevationDrive',
  'jump',
  'landingBrake',
  'escape',
  'stroke',
  'dorsalResponse',
  'foodIntake',
  'energy',
  'thoraxC',
  'spikes',
  'motorSpikes',
  'airForceX',
  'airForceY',
  'airForceZ',
]
if (meal)
  fields.push(
    'remaining',
    'oralVolume',
    'swallows',
    'lipContact',
    'aperture',
    'flow',
    'insulin',
    'tyramine',
    'akh',
    'hunger',
    'odorLeft',
    'odorRight',
    'tarsalLoad',
    'crop',
  )
if (withdraw) fields.push('setAside')
if (vision)
  fields.push(
    'front',
    'l2Input',
    'l2Transient',
    'frontalInhibition',
    'mdn',
    'frontAdapt',
    'support',
    'rimSamples',
  )
if (righting)
  fields.push(
    'dorsalLeft',
    'dorsalRight',
    'hindPadL',
    'hindPadR',
    'loadFeedback',
    'gripFraction',
    'hind15B',
    'hindTendon',
    'support',
    'rimSamples',
  )
if (hall)
  fields.push('LPT', 'DNa10', 'rawSweep', 'appliedSweep', 'steering', 'pamOccupancy', 'support', 'rimSamples')
const labels = [...fields, ...Array.from({ length: engine.G.nq }, (_, i) => 'q' + i)]
const target = resolve(
  args[1] ||
    fileURLToPath(new URL('../results/world/' + key + (tdt ? '-tdt' : '') + '.csv', import.meta.url)),
)
const csv = [labels.join(',')]
const pendingCSV = target + '.working-' + process.pid
let flushed = false
function flushRows() {
  appendFileSync(pendingCSV, csv.join('\n') + '\n', { flag: flushed ? 'a' : 'wx' })
  csv.length = 0
  flushed = true
}
const fine = new PackedPoses(engine.G.nq, secondary ? 0 : (right - left) * 20)
const sliceHash = createHash('sha256'),
  prefix = createHash('sha256')
let pressureTick = null
let wing
const avg = (x) => x.reduce((s, n) => s + n, 0) / x.length
const epoch = performance.now()
const result = trial(
  engine,
  test,
  (w, k) => {
    if (withdraw && test.move.includes(k)) assert.ok(w.rig.setFoodAside(!w.rig.heldFood))
    const a = w.flies[0],
      p = a.physical,
      b = a.brain,
      m = a.body,
      c = b.environment.flight,
      core = a.cord?.core
    if (vision) {
      if (k <= change) prefix.update(Float32Array.from(p.pose))
      if (k <= left || k > right) return
      sliceHash.update(Float32Array.from(p.pose))
    }
    if (righting) {
      if (!pressureTick) {
        prefix.update(Float32Array.from(p.pose))
        if (Math.max(...p.dorsal) > 0) pressureTick = k
      }
      if (k <= left || k > right) return
      sliceHash.update(Float32Array.from(p.pose))
    }
    const row = [
      k,
      a.x,
      a.y,
      p.thZ,
      p.up,
      m.frequency,
      m.left,
      m.right,
      p.travel,
      +p.airborne,
      p.flights.total,
      c.oa,
      c.wingSignal,
      b.jump,
      b.wings.arrest,
      b.alarm,
      m.stroke,
      a.recovery.tone,
      a.foodIntake,
      a.e,
      a.thermal.thorax,
      core?.fired ?? 0,
      core?.efferent ?? 0,
      ...p.airForce,
      ...(meal
        ? [
            w.food[0].amount,
            a.digest.volume,
            a.digest.sips,
            +!!p.mouth,
            b.mouth.open,
            a.intake,
            a.h.insulin,
            a.h.tyramine,
            a.h.akh,
            b.hunger,
            ...p.olfactory,
            Math.max(...p.tastePads),
            a.digest.crop,
          ]
        : []),
      ...(withdraw ? [w.rig.heldFood?.[0] || 0] : []),
      ...(vision
        ? [
            p.stimulus.front,
            a.eye.front?.tone || 0,
            a.eye.front?.transient || 0,
            c.frontalInhibition,
            b.legs.mdn.reduce((sum, v) => sum + v, 0) / b.legs.mdn.length,
            +!!a.eye.front,
            +!!p.support,
            p.rim,
          ]
        : []),
      ...(righting
        ? [
            ...p.dorsal,
            p.pads[4],
            p.pads[5],
            a.grip?.force || 0,
            a.grip?.fraction || 0,
            (a.grip?.drive?.flexors[4] || 0) + (a.grip?.drive?.flexors[5] || 0),
            (a.grip?.drive?.tendons[4] || 0) + (a.grip?.drive?.tendons[5] || 0),
            +p.support,
            p.rim,
          ]
        : []),
      ...(hall
        ? [
            avg(b.wings.flow),
            avg(b.wings.vertical),
            wing.raw / 10,
            wing.applied / 10,
            wing.transfer,
            c.maintenance ? avg(c.maintenance.pam) : 0,
            +!!p.support,
            p.rim,
          ]
        : []),
      ...Float32Array.from(p.pose),
    ]
    assert.equal(row.length, labels.length)
    assert.ok(row.every(Number.isFinite))
    // Bench-only intervention between two complete updates. No clock or
    // contact history enters the filter. Its initial adaptation state is zero.
    if (vision && k === test.adaptAfterTick) a.eye.front = new FrontalContrast()
    if (secondary) return
    assert.equal(p.micro.length, 20 * engine.G.nq)
    assert.ok(p.micro.every(Number.isFinite))
    assert.deepEqual(p.micro.subarray(-engine.G.nq), Float32Array.from(p.pose))
    fine.append(p.micro)
    csv.push(row.map((x, i) => (i < fields.length ? +x.toFixed(6) : x)).join(','))
    if (csv.length >= 128) flushRows()
  },
  {
    subframes: !secondary,
    setup: (w) => {
      if (hall)
        w.rig.inspectWing = (a, transfer) => {
          wing = { raw: 0, applied: 0, transfer }
          return (active, raw, amp) => {
            if (active) {
              wing.raw += raw
              wing.applied += amp
            }
          }
        }
    },
  },
)
if (!secondary) {
  if (!flushed) await writeFile(target, csv.join('\n') + '\n')
  else {
    if (csv.length) flushRows()
    await rename(pendingCSV, target)
  }
}
if (righting || vision) {
  const snapshot = {
    ...result,
    window: {
      left,
      right,
      ...(vision ? { pairedThrough: change } : { pressureTick }),
      prefix: prefix.digest('hex'),
      digest: sliceHash.digest('hex'),
    },
  }
  const out = resolve(args[3] || fileURLToPath(new URL('../results/world/' + key + '.json', import.meta.url)))
  await writeFile(out, JSON.stringify(snapshot, null, 2) + '\n')
}
if (hall)
  await writeFile(
    new URL('../results/world/' + key + '.json', import.meta.url),
    JSON.stringify(result, null, 2) + '\n',
  )
if (key === 'scene-4' || meal || righting || (vision && !secondary) || hall || args[2]) {
  // Lossless byte shuffle of 32-bit differences, one stream per coordinate
  // and byte significance. Every twentieth sample also exists in the CSV.
  const file =
    args[2] ||
    fileURLToPath(
      new URL(
        '../docs/recordings/' +
          (meal || righting || vision || hall ? key : tdt ? 'tdt-flight' : 'free-flight') +
          '.bin',
        import.meta.url,
      ),
    )
  const packed = await fine.write(file)
  console.log('Half-millisecond poses', fine.used, packed.bytes, packed.sha256)
}
console.log(
  'Captured',
  key,
  Math.round(performance.now() - epoch),
  'ms',
  result.poseDigest,
  result.animals[0].flights,
)
