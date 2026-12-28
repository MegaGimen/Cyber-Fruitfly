// A sustained sensory pulse and a freely moving animal answer different
// questions. Only the pulse rig assigns receptor stimuli. Motion runs use
// the room's own mechanical pads, pressure, mesh contact and accounting.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const args = process.argv.slice(2)
const get = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const mode = get('--mode', 'motion'),
  root = resolve(get('--source', '.')),
  out = get('--out')
assert.ok(out && !existsSync(out), 'Use a fresh output file')
assert.ok(['motion', 'pulse', 'field'].includes(mode))
const load = (path) => import(pathToFileURL(resolve(root, path)).href)
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G: g } = await load('thirst_circuit/candidate.mjs')
const { prepare } = await load('integrated/room_catalog.mjs')
const { IntakeLedger } = await load('labella/ledger.mjs')
const hash = () => createHash('sha256')
const path = resolve(root, 'thirst_circuit/afferents.json')
const extra = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
const ids = extra?.nodes.map((n) => n.bodyId) ?? []
const types = [
  'ISN',
  'PRW004',
  'GNG094',
  'PRW046',
  'GNG508',
  'LgAG2',
  'GNG353',
  'GNG468',
  'GNG588',
  'GNG108',
  'MN9',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
  'GNG458',
  'DNg100',
]
const slots = types.flatMap((k) => g.byType.get(k))
const cells = slots.map((i) => [g.nodes[i].type, g.nodes[i].side, g.nodes[i].bodyId])
const arms = {},
  checks = {},
  phenotype = {}
const targets =
  extra?.targets.map((t) => {
    const sum = g.inSum[t.node]
    assert.equal(t.local + t.added, sum)
    const aff = g.incoming[t.node].filter(([i]) => g.nodes[i].type === 'ISN')
    assert.equal(
      aff.reduce((s, [, v]) => s + v, 0),
      t.isn,
    )
    return {
      ...t,
      type: g.nodes[t.node].type,
      side: g.nodes[t.node].side,
      shareBefore: t.isn / t.local,
      shareAfter: t.isn / sum,
      shareSpecimen: t.isn / t.anatomical,
    }
  }) ?? []
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  mode,
  complete: false,
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  neurons: g.n,
  afferents: ids.length,
  targets,
  cells,
  arms,
  checks,
  phenotype,
}
assert.equal(report.gitDirty, false)
function save() {
  writeFileSync(out + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max, min, hypot } = Math
const round = (x) => +x.toFixed(6)
const state = (c) => slots.map((i) => c.v[i])
const record = (obj, k, u, t) => {
  if (u > 0) obj[k] ??= t
}
function run(key, scene, cut = {}, offset = null) {
  const cfg = prepare(scene)
  if (offset) {
    const a = cfg.flies[0]
    a.x += offset.x
    a.y += offset.y
    a.yaw += offset.yaw
    cfg.seed = offset.seed
  }
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  const ledger = new IntakeLedger(w)
  assert.equal(w.flies.length, 1)
  const phys = hash(),
    firing = hash()
  const first = {},
    last = {},
    sample = []
  let footTicks = 0,
    speedAtTouch = null,
    path = 0,
    minDistance = Infinity,
    preTaste = 0,
    maxMN9 = 0,
    peakHinge = 0,
    invalid = 0,
    wet = false
  for (let tick = 0; tick < 150; tick++) {
    const x = a.x,
      y = a.y
    w.step()
    ledger.tick(w)
    const q = a.jaw.last
    const mask = a.pads.last.hit.reduce((v, b, j) => (b >= 0 ? v | (1 << j) : v), 0)
    const speed = hypot(a.x - x, a.y - y) / 0.01
    const lip = q?.hit.includes(0) ?? false
    const tongue = a.brain.mouth
    const raw = state(c)
    const data = [
      w.ms,
      a.x,
      a.y,
      a.z,
      a.yaw,
      speed,
      mask,
      +lip,
      tongue.hinge,
      a.proboscis,
      tongue.lab[0],
      tongue.lab[1],
      a.stats.intakeBySource[0],
      a.stats.foodNL,
      a.stats.waterNL,
      a.thermal.fluid.absorbed,
    ]
    if (!wet && !lip && !mask) preTaste = max(c.mn9, preTaste)
    wet ||= lip || !!mask
    if (mask) {
      footTicks++
      speedAtTouch ??= speed
    }
    path += speed * 0.01
    minDistance = min(minDistance, hypot(a.x - w.food[0].x, a.y - w.food[0].y))
    const signals = {
      foot: mask,
      sugar: max(...c.gustation.tarsal),
      lip: +lip,
      mn9: c.mn9 > 1e-4,
      hinge: tongue.hinge > 1e-4,
      opening: tongue.open > 1e-4,
      draw: a.stats.intakeBySource[0],
      swallow: a.stats.foodNL + a.stats.waterNL,
      absorption: a.thermal.fluid.absorbed,
    }
    for (const [k, v] of Object.entries(signals))
      if (v > 0) {
        record(first, k, v, w.ms)
        last[k] = w.ms
      }
    maxMN9 = max(maxMN9, c.mn9)
    peakHinge = max(peakHinge, tongue.hinge)
    if (!data.every(Number.isFinite) || !raw.every(Number.isFinite)) invalid++
    phys.update(JSON.stringify(data))
    firing.update(new Uint8Array(c.v.buffer, c.v.byteOffset, c.v.byteLength))
    if (tick % 5 === 4 || Object.values(first).includes(w.ms)) sample.push([...data, ...raw].map(round))
  }
  assert.equal(invalid, 0)
  const result = {
    scene,
    offset,
    cut,
    first,
    last,
    maxMN9,
    preTaste,
    peakHinge,
    footTicks,
    speedAtTouch,
    path,
    minDistance,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    ledger: ledger.data[0],
    error: ledger.error,
    body: phys.digest('hex'),
    brain: firing.digest('hex'),
    sample,
  }
  arms[key] = result
  console.log(
    key,
    first.foot,
    first.lip,
    first.swallow,
    round(result.foodNL),
    round(result.waterNL),
    'baseline',
    round(preTaste),
  )
  save()
}
function pulses(
  key,
  { hungry = true, hydrated = true, side = 0, kind = 'tarsal', cut = {}, duration = 300 } = {},
) {
  const c = new UnifiedLocalCircuit()
  const m = {
    isn: new Float64Array(4),
    prwIn: new Float64Array(1),
    prw: new Float64Array(4),
    ipc: new Float64Array(16),
    glucose: hungry ? 0.1 : 0.85,
  }
  c.initEndocrine(m)
  const h = { akh: hungry ? 1 : 0.05, insulin: hungry ? 0.05 : 0.9 }
  const fly = { h, thermal: { water: hydrated ? 0.98 : 0.42, fluid: {} }, brain: { alarm: 0 } }
  const s = {
    native: 1,
    crop: 0,
    thirst: 1 - fly.thermal.water,
    humidity: [50, 50],
    tarsal: [0, 0, 0, 0, 0, 0],
    distalMM: [0, 0, 0, 0, 0, 0],
    waterPads: [0, 0],
    sweetLips: [0, 0],
    waterLips: [0, 0],
    sweetLipsMM: [500, 500],
  }
  const samples = [],
    trace = hash()
  let early = 0,
    tail = 0,
    peak = 0,
    hinge = 0,
    settle = 0,
    firstMS = null,
    withdrawal = null
  for (let t = 0; t < 300 + duration + 1000; t += 10) {
    const on = t >= 300 && t < 300 + duration
    for (let j = 0; j < 2; j++) {
      s[kind][j] = +(on && (side < 0 || j === side))
      s.distalMM[j] = 100 * s.tarsal[j]
    }
    c.stepEndocrine(fly, m, cut, 0.01)
    c.step(s, h, fly, cut, 0.01)
    const ms = t + 10,
      timeAfterOff = ms - 300 - duration
    if (t < 300) early = max(early, c.mn9)
    if (on) {
      peak = max(peak, c.mn9)
      hinge = max(hinge, c.mn4)
      if (c.mn9 > 1e-4) firstMS ??= ms - 300
    }
    if (timeAfterOff === 350) withdrawal = c.mn9
    if (timeAfterOff >= 350) tail = max(tail, c.mn9)
    if (timeAfterOff >= 900) settle = max(settle, c.mn9)
    const v = [ms, c.mn9, c.mn4, c.labL, c.labR, c.gustation.deflection, ...state(c)]
    assert.ok(v.every(Number.isFinite))
    trace.update(JSON.stringify(v))
    if (ms % 50 === 0 || ms === 300 + duration) samples.push(v.map(round))
  }
  arms[key] = {
    kind,
    hungry,
    hydrated,
    duration,
    side,
    cut,
    early,
    firstMS,
    peak,
    hinge,
    withdrawal,
    tail,
    settle,
    digest: trace.digest('hex'),
    samples,
  }
  console.log(key, ...[early, peak, withdrawal, settle].map(round))
  save()
}
if (mode === 'pulse') {
  report.columns = 'ms meanMN9 meanMN4 labL labR shaft | cells'
  report.scope =
    'Fixed AKH, hydration, insulin and glucose. Step endocrine and neural states together. 300 ms before, 1000 ms after stimulation. Only the indicated sensory receptor is exposed.'
  for (const [key, q] of Object.entries({
    left: {},
    right: { side: 1 },
    both: { side: -1 },
    fed: { hungry: false },
    dry: { hydrated: false },
    water: { side: -1, kind: 'waterLips', hungry: false, hydrated: false },
    waterL: { kind: 'waterLips', hungry: false, hydrated: false },
    waterR: { side: 1, kind: 'waterLips', hungry: false, hydrated: false },
    lip: { kind: 'sweetLips' },
    short: { duration: 20 },
    off: { cut: { LgAG2: true } },
    isn: { cut: { ISN: true } },
    no353: { cut: { GNG353: true } },
    no108: { cut: { GNG108: true } },
    ...(extra ? { silent: { cut: { oralAfferents: true } }, byNumber: { cut: { bodyIds: ids } } } : {}),
    restore: {},
  }))
    pulses(key, q)
  checks.noEarly = Object.values(arms).every((x) => x.early < 0.05)
  checks.noSustained = Object.values(arms).every((x) => x.settle < 0.05)
  checks.noGRN = arms.off.peak === 0
  checks.reconnect = arms.left.digest === arms.restore.digest
  if (extra) checks.sameCut = arms.silent.digest === arms.byNumber.digest
  phenotype.noTail350 = Object.values(arms).every((x) => x.tail < 0.05)
  phenotype.bothForelegs = arms.left.peak > 0 && arms.right.peak > 0
  phenotype.bothSidesWater = arms.waterL.peak > 0 && arms.waterR.peak > 0
  phenotype.relay = arms.no353.peak === 0 && arms.no108.peak === 0
} else {
  report.columns = 'ms x y z yaw speed mask lip hinge proboscis labL labR drawn food water absorbed | cells'
  report.scope =
    '1.50 s free motion. No messages to neurons or legs. Both mesh samples, source depletion and pharynx checked on every tick. Development conditions, not a final holdout.'
  if (mode === 'motion') {
    const observed = {
      original: {},
      noGRN: { LgAG2: true },
      noRelay: { GNG353: true },
      noRoundup: { GNG108: true },
      noMN9: { MN9: true },
      noHinge: { MN4a: true, MN4b: true },
      noLab: { MN6: true, MN7: true },
      ...(extra ? { silent: { oralAfferents: true }, byNumber: { bodyIds: ids }, no096: { GNG096: true } } : {}),
      noISN: { ISN: true },
      reconnect: {},
    }
    for (const [key, cut] of Object.entries(observed)) run(key, 'dropHalf', cut)
    for (const k of ['dropFruit', 'dropSip', 'dropSmall', 'dropTaste', 'dropWater', 'dropDry']) run(k, k)
    const equal = (r, s) => r.body === s.body && r.brain === s.brain
    checks.reconnect = equal(arms.original, arms.reconnect)
    if (extra) checks.sameCut = equal(arms.silent, arms.byNumber)
    checks.noBypass = ['noMN9', 'noHinge', 'noLab'].every((k) => arms[k].ledger.drawn === 0)
    phenotype.independentIntake = arms.original.foodNL > 0 && arms.dropSip.waterNL > 0 && arms.dropFruit.foodNL > 0
    phenotype.sequence =
      arms.original.first.foot < arms.original.first.mn9 &&
      arms.original.first.mn9 <= arms.original.first.lip &&
      arms.original.first.lip <= arms.original.first.draw &&
      arms.original.first.draw <= arms.original.first.swallow
    phenotype.ascending =
      ['noGRN', 'noRelay', 'noRoundup'].every((k) => arms[k].foodNL === 0) && arms.original.foodNL > 0
  } else {
    // The same list is provided to both versions. Never discard a miss.
    const data = JSON.parse(readFileSync(get('--layout')))
    report.layout = data
    for (const [j, row] of data.entries()) run('trial' + j, row.scene, {}, row)
    report.counts = Object.fromEntries(
      [...new Set(data.map((u) => u.scene))].map((k) => {
        const r = Object.values(arms).filter((x) => x.scene === k)
        return [
          k,
          {
            n: r.length,
            foot: r.filter((x) => x.first.foot).length,
            lip: r.filter((x) => x.first.lip).length,
            swallow: r.filter((x) => x.first.swallow).length,
            foodNL: r.reduce((t, x) => t + x.foodNL, 0),
            waterNL: r.reduce((t, x) => t + x.waterNL, 0),
          },
        ]
      }),
    )
  }
  checks.ledger = Object.values(arms).every((x) => x.error < 1e-5)
  checks.noPretaste = Object.values(arms).every((x) => x.preTaste < 0.05)
}
assert.ok(clean() && git('rev-parse', 'HEAD') === report.gitHead)
report.complete = true
report.mechanism = Object.values(checks).every(Boolean)
report.allPassed = mode === 'field' ? null : report.mechanism && Object.values(phenotype).every(Boolean)
save()
console.log(checks, phenotype)
if (report.allPassed === false) process.exitCode = 1
