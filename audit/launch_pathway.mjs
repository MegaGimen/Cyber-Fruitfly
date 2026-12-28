// A free-body assay of the local launch pathway. The condition manipulates
// receptor currents or membranes, never commands a takeoff or a landing.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { launchState as map } from '../thirst_circuit/recruitment.mjs'
import { scene } from '../survival3/layout.mjs'
import { setup } from '../unified/scenes.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const { max, min, hypot, abs } = Math
const ids = (key) => map.maps[key].map((i) => map.ids[i][0])
const hash = () => createHash('sha256')
const names = Object.keys(map.maps)
const command = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const owners = (a) => {
  const t = a.thirstCandidate,
    b = a.brain
  return {
    core: t.circuit.v,
    steer: b.compass.steer,
    aotu: b.v,
    lh: b.wings.lh,
    bridge: b.wings.bridge,
    'filter.ppm': a.reproductive.filter?.ppm,
    ...Object.fromEntries(['pc', 'relay', 'mal', 'vis', 'aspK'].map((k) => ['court.' + k, t.court?.[k]])),
  }
}
export function trial(condition, seconds, cut = {}, seed = 1, challenge = false) {
  const cfg =
    condition === 'normal' || condition === 'depleted' || condition === 'open'
      ? scene(seed, 1, 'normal')
      : setup(condition)
  if (condition === 'depleted' || condition === 'open') cfg.food = []
  if (condition === 'depleted') Object.assign(cfg.flies[0], { energy: 0.38, water: 0.72 })
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    b = a.brain,
    t = a.thirstCandidate,
    q = t.launch,
    f = b.environment.flight
  const obs = owners(a)
  const h = hash(),
    peak = {},
    sums = {},
    points = [],
    bouts = []
  const d = hash()
  let maximumDuplicateError = 0,
    diverse = 0,
    dist = 0,
    air = 0,
    maxDiff = 0,
    wingSteps = 0
  let flying = null,
    firstIntake = null
  let changed = 0
  const support = () => a.airborne || (a.z > 0.6 && a.stimulus.foot < 0.1 && b.flight > 0.05)
  const tally = (k, v) => {
    assert.ok(Number.isFinite(v), k)
    sums[k] = (sums[k] ?? 0) + v
    peak[k] = max(peak[k] ?? 0, v)
  }
  if (challenge) {
    // Original global OA, flight evidence and commitment readouts. A late
    // perturbation cannot feed into this step. A pre-step one tests memory.
    const forward = f.afferents
    f.afferents = (brain, s, c) => {
      f.oa = 0.99991
      f.evidence = -1000
      f.ready = 0.99991
      f.habituation = 0.77
      env().appetitive = env().tendency = 0.99
      changed++
      forward(brain, s, c)
    }
  }
  function env() {
    return b.environment
  }
  for (let tick = 1; tick <= seconds * 100; tick++) {
    const x = a.x,
      y = a.y,
      z = a.z
    w.step()
    assert.ok(a.alive && Number.isFinite(a.x + a.y + a.z + a.e + a.thermal.water))
    const now = !!support()
    if (now) {
      if (!flying) {
        flying = { start: w.ms, peakZ: 0, ms: 0 }
        bouts.push(flying)
      }
      flying.peakZ = max(flying.peakZ, a.z)
      flying.ms += 10
      air++
    } else if (flying) {
      flying.end = w.ms
      flying = null
    }
    const ds = hypot(a.x - x, a.y - y, a.z - z)
    dist += ds
    if (a.stats.foodNL + a.stats.waterNL > 0) firstIntake ??= w.ms
    const spread = max(...f.oct) - min(...f.oct)
    if (spread > 1e-5) diverse++
    for (const [k, v] of Object.entries({
      oa: f.oa,
      spread,
      drive: f.driveMean,
      leg: f.legSignal,
      wing: f.wingSignal,
      z: a.z,
      speed: ds / 0.01,
      actualPower: b.power,
      stroke: a.body.stroke,
      unload: b.wings.unloaded,
      footSupport: a.stimulus.foot,
      advance: b.advance,
      alarm: b.alarm,
      sound: a.nextSong ?? 0,
    }))
      tally(k, v)
    if (f.wingSignal > 0) wingSteps++
    for (const key of names) {
      const ix = map.maps[key]
      for (let j = 0; j < ix.length; j++)
        maximumDuplicateError = max(maximumDuplicateError, abs(f[key][j] - q.rate[ix[j]]))
    }
    for (const [i, key, j] of map.owners) if (obs[key]) maxDiff = max(maxDiff, abs(q.rate[i] - obs[key][j]))
    for (const [j, i] of map.touch) maxDiff = max(maxDiff, abs(q.rate[i] - b.legs.touchIN[j]))
    h.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.e,
        a.thermal.water,
        a.body.stroke,
        a.stats.foodNL,
        a.stats.waterNL,
        w.light,
      ]),
    )
    d.update(JSON.stringify([f.oct, f.drive, f.legSignal, f.wingSignal]))
    if (tick % 100 === 0)
      points.push({
        ms: w.ms,
        x: a.x,
        y: a.y,
        z: a.z,
        air,
        oa: f.oa,
        drive: f.driveMean,
        leg: f.legSignal,
        wing: f.wingSignal,
      })
    if (tick % 3000 === 0) globalThis.gc?.()
  }
  return {
    condition,
    seed,
    seconds,
    initial: cfg.flies[0],
    cut,
    changed,
    diverse,
    steps: q.afferents,
    maximumDuplicateError,
    maxDiff,
    dist,
    netAir: air * 0.01,
    bouts,
    wingSteps,
    flightCounter: a.thorax.air?.total ?? a.stats.flights,
    firstIntake,
    waterNL: a.stats.waterNL,
    foodNL: a.stats.foodNL,
    maxError: w.maxError,
    peak,
    means: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, v / (100 * seconds)])),
    body: h.digest('hex'),
    path: d.digest('hex'),
    points,
  }
}
function main() {
  const file = process.argv[process.argv.indexOf('--out') + 1]
  assert.ok(process.argv.includes('--out'))
  const brief = process.argv.includes('--brief')
  const sec = brief ? 4 : 15
  const arms = {}
  const run = (label, ...args) => {
    globalThis.gc?.()
    const a = (arms[label] = trial(...args))
    console.log(
      '[launch]',
      label,
      'n',
      a.steps,
      'air',
      a.netAir.toFixed(2),
      'counter',
      a.flightCounter,
      'bouts',
      a.bouts.length,
      'distinctOA',
      a.diverse,
      'peak',
      ...['oa', 'drive', 'wing', 'leg', 'z'].map((k) => a.peak[k].toFixed(4)),
      'duplicates',
      a.maximumDuplicateError,
      a.maxDiff,
      a.body.slice(0, 10),
    )
  }
  const inputs = {
    oaOff: { OA: true },
    oaIds: { bodyIds: ids('oct') },
    oaAxons: { oaAxons: true },
    voluntaryOff: { voluntary: true },
    dnIds: { bodyIds: ids('drive') },
  }
  run('intact', 'depleted', sec)
  for (const [name, cut] of Object.entries(inputs)) run(name, 'depleted', sec, cut)
  run('poison', 'depleted', sec, {}, 1, true)
  run('restored', 'depleted', sec)
  if (!brief) {
    run('reflight', 'depleted', 45)
    run('normal', 'normal', 60)
    run('open', 'open', 45)
    run('quiet', 'open', 45, { quietOA: true })
    run('noAfferents', 'open', 45, { oaAfferents: true })
  }
  const r = arms.intact,
    names = Object.keys(arms)
  const checks = {
    finite: names.every((k) => arms[k].maxError < 1e-5),
    sameState: names.every((k) => arms[k].maximumDuplicateError === 0 && arms[k].maxDiff === 0),
    perCell: r.diverse > 0 && r.peak.oa > 0,
    oaAllOff: arms.oaIds.peak.oa === 0 && arms.oaOff.peak.oa === 0,
    oaClassEqualsIds: arms.oaIds.path === arms.oaOff.path && arms.oaIds.body === arms.oaOff.body,
    releaseMatters: arms.oaAxons.body !== r.body && arms.oaAxons.peak.oa > 0,
    drivesOff: arms.voluntaryOff.peak.drive === 0 && arms.dnIds.peak.drive === 0,
    motorsDown: arms.voluntaryOff.peak.wing < r.peak.wing && arms.voluntaryOff.peak.leg < r.peak.leg,
    bodyChanges: arms.voluntaryOff.body !== r.body,
    exactReplay: r.body === arms.restored.body && r.path === arms.restored.path,
    legacyReadoutsIrrelevant:
      arms.poison.changed === r.steps && arms.poison.body === r.body && arms.poison.path === r.path,
  }
  if (!brief)
    Object.assign(checks, {
      repeated: arms.reflight.bouts.length >= 2 && arms.reflight.flightCounter > 0,
      ordered: arms.reflight.bouts.some((b, i, l) => l[i + 1] && l[i + 1].start > b.end),
      noScheduledCue: arms.reflight.bouts.some((b) => b.ms >= 100),
      inputMatters: arms.noAfferents.body !== arms.open.body,
    })
  const result = {
    gitHead: command('rev-parse', 'HEAD'),
    gitDirty: !!command('status', '--porcelain', '--', 'thirst_circuit', 'audit', 'reproduction'),
    brief,
    scope:
      'Acute branch perturbations only. Actual air from z, load and drive. Additional counter supplied independently by thorax.',
    graphSha256: hash().update(readFileSync('thirst_circuit/recruitment.json')).digest('hex'),
    checks,
    allPassed: Object.values(checks).every(Boolean),
    arms,
  }
  writeFileSync(file, JSON.stringify(result, null, 2) + '\n')
  console.log('checks', checks)
  if (!result.allPassed) process.exitCode = 1
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
