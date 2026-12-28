// Thoma 2016 and Sapkal 2024. The active surface spans the trial floor,
// not a binary choice arena. Measure translations, turns and circuit activity
// before interpreting a change in either speed or dwell as a stop.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, renameSync, writeFileSync } from 'node:fs'
import { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G as g } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import atlas from '../thirst_circuit/segmental_taste.json' with { type: 'json' }
import { tasteToStride, tasteToSupport } from '../thirst_circuit/leg_taste.mjs'
import { strideRefHz } from '../thirst_circuit/stride.mjs'

const { abs, min, max, hypot, sin, cos, atan2 } = Math
const option = (name, other = null) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : other
const mode = option('--mode', 'pulse'),
  path = option('--out')
assert.ok(path && !existsSync(path) && ['pulse', 'dry', 'transfer'].includes(mode))
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const median = (v) => {
  const u = [...v].sort((x, y) => x - y)
  return 0.5 * (u[Math.floor((u.length - 1) / 2)] + u[Math.floor(u.length / 2)])
}
const rnd = (v) => +v.toFixed(7)
const names = [
  'LgLG4',
  'LgAG2',
  'AN01B004',
  'AN09B033',
  'IN12B007',
  'IN13B017',
  'GNG353',
  'GNG458',
  'DNg60',
  'MN9',
]
const positions = names.map((t) => g.byType.get(t))
const maxOf = (q, x) => q.reduce((z, k) => max(z, x[k]), 0)
const peaks = (c) => positions.map((ii) => maxOf(ii, c.v))
const checksum = () => createHash('sha256')
const fullIDs = positions[0].map((i) => g.nodes[i].bodyId)
const arms = {},
  checks = {},
  phenotype = {}
const result = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  mode,
  scope:
    mode === 'pulse'
      ? 'Independent 100 mM exposure on tarsomere 4 or 5. No motor stimulus.'
      : 'Free motion on a single dry floor with either no sugar or residue from 2 M sucrose. No liquid. 1.5 seconds, unrestrained. Not a preference or multi-animal assay.',
  neurons: g.n,
  signals: names,
  complete: false,
  arms,
  checks,
  phenotype,
}
function save() {
  writeFileSync(path + '.part', JSON.stringify(result, null, 2) + '\n')
  renameSync(path + '.part', path)
}
function stimulus(key, leg, segment, cut = {}) {
  const c = new UnifiedLocalCircuit()
  const s = {
    thirst: 0.5,
    humidity: [50, 50],
    crop: 0,
    native: 1,
    tarsal: Array(6).fill(0),
    distalMM: Array(6).fill(0),
    fourthMM: Array(6).fill(0),
    waterPads: [0, 0],
    waterLips: [0, 0],
    sweetLips: [0, 0],
  }
  const legRates = new Float64Array(atlas.rhythm.length)
  const brk = new Float64Array(atlas.brake.length)
  const peak = new Float64Array(g.n)
  let maxSupport = 0,
    maxWalk = 0
  const digest = checksum()
  for (let k = 0; k < 60; k++) {
    const source = segment === 4 ? s.fourthMM : s.distalMM
    source[leg] = k >= 10 && k < 30 ? 100 : 0
    c.step(s, { akh: 0.8, insulin: 0.05 }, { brain: { alarm: 0 } }, cut, 0.01)
    tasteToStride(c, legRates.fill(0), 0.03 * strideRefHz, cut)
    tasteToSupport(c, brk.fill(0), 1 / 105, cut)
    for (let j = 0; j < peak.length; j++) peak[j] = max(peak[j], c.v[j])
    for (const x of brk) maxSupport = max(maxSupport, abs(x))
    for (const x of legRates) maxWalk = max(maxWalk, abs(x))
    digest.update(new Uint8Array(c.v.buffer)).update(new Uint8Array(c.vMean.buffer))
  }
  const active = positions[0].filter((i) => peak[i] > 0).map((i) => [g.nodes[i].bodyId, g.nodes[i].leg, peak[i]])
  const x = (arms[key] = {
    leg,
    segment,
    cut,
    active,
    peak: positions.map((q) => maxOf(q, peak)),
    maxWalk,
    maxSupport,
    digest: digest.digest('hex'),
  })
  console.log(key, active.length, x.peak.slice(0, 5).map(rnd), rnd(maxSupport), rnd(maxWalk))
}
function free(key, treated, cut = {}) {
  const cfg = prepare('dropHalf')
  cfg.food = [
    {
      x: 0,
      y: 0,
      r: 48,
      units: 1,
      dry: true,
      aroma: 0,
      protein: 0,
      acv: 0,
      sweetness: +treated,
      molarity: treated ? 2 : 0,
    },
  ]
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0],
    c = a.thirstCandidate.circuit
  assert.ok(w.food[0].dry && w.food[0].aqueous === 0 && w.food[0].waterActivity === 0)
  const signal = checksum(),
    motion = checksum(),
    high = names.map(() => 0)
  let walked = 0,
    turned = 0,
    ground = 0,
    brake = 0,
    netSpeed = 0,
    count = 0,
    pads = 0,
    lip = 0
  const line = []
  for (let i = 0; i < 150; i++) {
    const x = a.x,
      y = a.y,
      ori = a.yaw
    w.step()
    assert.ok(
      a.alive &&
        w.food[0].amount === 1 &&
        a.stats.intakeBySource[0] === 0 &&
        a.stats.foodNL === 0 &&
        a.stats.waterNL === 0,
    )
    const dist = hypot(a.x - x, a.y - y)
    const angle = abs(atan2(sin(a.yaw - ori), cos(a.yaw - ori)))
    walked += dist
    turned += angle
    const foot = a.pads.last.hit.some((j) => j === 0)
    const lips = !!a.jaw.last?.hit.includes(0)
    if (foot) pads++
    if (lips) lip++
    const raw = peaks(c)
    const support = max(...c.maintenance.brk)
    brake = max(brake, support)
    for (const [k, x] of raw.entries()) high[k] = max(high[k], x)
    if (a.mech.foot > 0.5) {
      ground++
      netSpeed += dist
    }
    count++
    const u = [w.ms, a.x, a.y, a.z, a.yaw, dist * 100, angle * 100, +foot, +lips, a.proboscis, a.mech.foot]
    const v = [...raw, support, c.dng100, ...a.brain.legs.state.slice(0, 2)]
    assert.ok([...u, ...v].every(Number.isFinite))
    motion.update(JSON.stringify(u))
    signal.update(JSON.stringify(v))
    if (i < 10 || i % 10 === 9) line.push([...u, ...v].map(rnd))
  }
  const v = (arms[key] = {
    treated,
    cut,
    pads,
    lip,
    ground,
    peak: high,
    brake,
    travel: walked,
    speed: walked / (count * 0.01),
    groundSpeed: ground ? netSpeed / (ground * 0.01) : null,
    absoluteYaw: turned,
    turnRate: turned / (count * 0.01),
    finalFlight: a.thorax.air.total,
    intake: a.stats.intakeBySource[0],
    motion: motion.digest('hex'),
    signal: signal.digest('hex'),
    line,
  })
  console.log(key, 'mm/s', rnd(v.speed), 'rad/s', rnd(v.turnRate), 'BRK', rnd(brake), 'feet', pads, 'lip', lip)
  save()
}
assert.equal(result.gitDirty, false)
if (mode === 'pulse') {
  for (let j = 0; j < 6; j++) for (const seg of [4, 5]) stimulus('leg' + j + '_' + seg, j, seg)
  for (const [k, cut] of Object.entries({
    off: { stGRN: true },
    type: { LgLG4: true },
    ids: { bodyIds: fullIDs },
    reconnect: {},
    noCentral: { LgAG2: true },
    noWalk: { segmentToCPG: true },
    noSupport: { segmentToBRK: true },
  }))
    stimulus(k, 0, 4, cut)
  const fields = atlas.maps[0]
  checks.assignment = Object.entries(arms)
    .filter(([key]) => key.startsWith('leg'))
    .every(([, r]) => {
      const nodes = fields.filter(([, l, seg]) => r.leg === l && r.segment === seg).map(([j]) => g.nodes[j].bodyId)
      return r.active.length === nodes.length && r.active.every(([id, k]) => k === r.leg && nodes.includes(id))
    })
  checks.localOnly = arms.leg0_4.peak[0] > 0 && arms.leg0_4.peak[1] === 0 && arms.noCentral.peak[0] > 0
  checks.fifth = arms.leg0_5.peak[0] > 0 && arms.leg0_5.peak[1] > 0
  checks.silence =
    arms.off.peak[0] === 0 && arms.type.digest === arms.ids.digest && arms.ids.digest === arms.off.digest
  checks.reconnect = arms.leg0_4.digest === arms.reconnect.digest
  checks.motor =
    arms.leg0_4.maxWalk > 0 &&
    arms.leg0_4.maxSupport > 0 &&
    arms.noWalk.maxWalk === 0 &&
    arms.noSupport.maxSupport === 0 &&
    arms.noWalk.maxSupport === arms.leg0_4.maxSupport &&
    arms.noSupport.maxWalk === arms.leg0_4.maxWalk
} else {
  result.columns = 'ms x y z yaw speed absTurn feet lip proboscis support | signals | BRK DNg100 gaitL gaitR'
  if (mode === 'dry') {
    free('blank', false)
    for (const [k, cut] of Object.entries({
      sucrose: {},
      noLocal: { stGRN: true },
      localIds: { bodyIds: fullIDs },
      noAscending: { atGRN: true },
      noFG: { GNG458: true },
      noBB: { DNg60: true },
      noBRK: { BRK: true },
      noCPGProjection: { segmentToCPG: true },
      noSupportProjection: { segmentToBRK: true },
      tasteOff: { taste: true },
      reconnect: {},
    }))
      free(k, true, cut)
    const x = arms.sucrose
    const same = (a, b) => a.motion === b.motion && a.signal === b.signal
    checks.dry = Object.values(arms).every((z) => z.intake === 0)
    checks.isolated =
      arms.blank.peak[0] === 0 &&
      x.peak[0] > 0 &&
      arms.noLocal.peak[0] === 0 &&
      arms.noLocal.peak[1] > 0 &&
      arms.noAscending.peak[0] > 0 &&
      arms.noAscending.peak[1] === 0
    checks.reconnect = same(x, arms.reconnect)
    checks.ids = same(arms.noLocal, arms.localIds)
    checks.noTaste = same(arms.tasteOff, arms.blank)
    phenotype.walkSlows = x.speed < arms.blank.speed
    phenotype.turnSlows = x.turnRate < arms.blank.turnRate
    phenotype.stGRNWalk = arms.noLocal.speed > x.speed
    phenotype.stGRNTurn = arms.noLocal.turnRate > x.turnRate
    phenotype.fg = arms.noFG.speed > x.speed
    phenotype.brkNotNeeded = arms.noBRK.speed < arms.blank.speed
  } else {
    for (let j = 0; j < atlas.maps.length; j++) free('map' + j, true, { sensillumMap: j })
    free('localOff', true, { stGRN: true })
    const mapped = Object.values(arms).slice(0, atlas.maps.length)
    result.medianSpeed = median(mapped.map((x) => x.speed))
    result.medianTurn = median(mapped.map((x) => x.turnRate))
    result.slower = mapped.filter((x) => x.speed < arms.localOff.speed).length
    result.lessTurning = mapped.filter((x) => x.turnRate < arms.localOff.turnRate).length
    checks.dry = Object.values(arms).every((z) => z.intake === 0)
    phenotype.walk = result.medianSpeed < arms.localOff.speed
    phenotype.turn = result.medianTurn < arms.localOff.turnRate
  }
}
assert.ok(clean() && result.gitHead === git('rev-parse', 'HEAD'))
result.complete = true
result.mechanism = Object.values(checks).every(Boolean)
result.allPassed = result.mechanism && Object.values(phenotype).every(Boolean)
save()
console.log(checks, phenotype)
if (!result.allPassed) process.exitCode = 1
