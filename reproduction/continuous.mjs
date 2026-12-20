// A single release with age, organs, pressure, neural and physical state
// evolving continuously. No action schedule or reset enters the arena.
import { readFile, writeFile, rename, mkdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import assert from 'node:assert/strict'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { revision as base } from '../habitat/checkpoint.mjs'
import { mean } from '../motor/connect.mjs'
import { release } from './mating.mjs'
import { install as installProbe, ProbeCircuit } from './burrow/probe.mjs'
import { LocalCord } from './detachment.mjs'
import { ReproductivePair } from './arena.mjs'
const out = fileURLToPath(new URL('../results/reproduction/', import.meta.url))
const digest = createHash('sha256').update(base)
for (const file of [
  'arena.mjs',
  'organs.mjs',
  'abdominal.mjs',
  'engagement.mjs',
  'coupling.mjs',
  'oviposition.mjs',
  'abdominal.json',
  'male.json',
  'female.json',
  'banc.json',
])
  digest.update(readFileSync(new URL(file, import.meta.url)))
export const revision = digest.digest('hex')
const motorHash = createHash('sha256').update(revision)
for (const file of ['detachment.mjs', 'grip.json'])
  motorHash.update(readFileSync(new URL(file, import.meta.url)))
export const motorRevision = motorHash.digest('hex')
// Keep both earlier primary arms byte-compatible with their saved experiments.
const probeHash = createHash('sha256').update(motorRevision)
for (const f of [
  'burrow/probe.mjs',
  'burrow/afferents.json',
  'presets.mjs',
  '../results/reproduction/surface-reference.json',
]) {
  probeHash.update(readFileSync(new URL(f, import.meta.url)))
}
export const probeRevision = probeHash.digest('hex')
const { abs, max, hypot, min } = Math
const round = (x) => +x.toFixed(6)
const originalColumns =
  'time x1 y1 z1 yaw1 x2 y2 z2 yaw2 energy1 energy2 water1 water2 visual P1 wing song vpoEN opening extrusion aSP22 terminal combs gap clasp seal crz cAMP CaMKII ssft tauCDN CDN release sperm stored used SP ovulin Lgr3 OA uterus load spsn sag pC1 oviIN oviEN oviDN bristles ppk premotor CMU_L CMU_R bend tipZ indent expulsion eggs'.split(
    ' ',
  )
const localColumns = [...originalColumns, 'request', 'sensory', 'localGaba', 'localMotor']
const probeColumns = [
  ...localColumns,
  'ascendingI',
  'ascendingE',
  'amplitude',
  'phase',
  'penetration',
  'tipX',
  'tipY',
  'site',
]
function point(w) {
  const a = w.male,
    f = w.female,
    s = a.reproductive.cord,
    v = f.reproductive,
    t = v.tract,
    c = f.brain.banc,
    b = a.brain
  const n = [
    w.t,
    a.x,
    a.y,
    a.z,
    a.yaw,
    f.x,
    f.y,
    f.z,
    f.yaw,
    a.e,
    f.e,
    a.thermal.water,
    f.thermal.water,
    b.retina,
    b.P1,
    b.songMotor,
    a.muscle.song,
    mean(c.vpoEN),
    c.aperture,
    c.extrusion,
    a.reproductive.engagement.current,
    a.reproductive.engagement.unit,
    w.combs.grasp,
    w.link.separation,
    w.link.clasp,
    w.link.seal,
    s.population,
    mean(s.camp),
    mean(s.calmodulin),
    s.ssft,
    s.tau,
    s.activity,
    s.release,
    t.spermReceived,
    t.stored,
    t.used,
    c.receptor,
    t.ovulin,
    t.Lgr3,
    t.OA,
    +!!t.uterus,
    t.tension,
    mean(c.spsn),
    mean(c.sag),
    mean(c.pC1),
    mean(c.oviIN),
    mean(c.oviEN),
    c.decision,
    mean(c.bristle),
    mean(c.ppk),
    mean(c.interneuron),
    ...c.cmu,
    c.bend,
    v.sensor.z,
    v.sensor.indent,
    t.expulsion,
    t.eggs.length,
  ]
  if (s instanceof LocalCord) n.push(s.request, s.sensory, s.localGaba, s.localMotor)
  if (c instanceof ProbeCircuit)
    n.push(
      c.biasI,
      c.biasE,
      c.amplitude,
      c.phase,
      v.sensor.penetration,
      v.sensor.x,
      v.sensor.y,
      v.sensor.contact?.index ?? -1,
    )
  assert.equal(
    n.length,
    (c instanceof ProbeCircuit ? probeColumns : s instanceof LocalCord ? localColumns : originalColumns)
      .length,
  )
  assert.ok(n.every(Number.isFinite))
  return n.map(round)
}
async function atomic(file, data) {
  const temp = file + '.' + process.pid + '.part'
  await writeFile(temp, data)
  await rename(temp, file)
}
function scene(key) {
  // Development configurations intentionally retain both the intermittent
  // and stable short-window encounters. New release parameters are explicit.
  const cases = {
    develop: [5, 84971, -0.48, 0.04],
    near: [3, 4119, 0, 0],
    heldA: [4.3, 52249, 0.34, -0.07],
    heldB: [7.8, 78823, -0.85, 0.095],
    heldC: [6.6, 93811, 0.58, -0.15],
  }
  assert.ok(key in cases)
  const cfg = release(...cases[key])
  cfg.substrates = [{ x: 0, y: 0, r: 65, compliance: 1, sucrose: 0 }]
  return cfg
}
export async function run(key, arm, duration, smoke = false, local = false, probe = false) {
  local = local || probe
  const model = probe ? probeRevision : local ? motorRevision : revision
  const columns = probe ? probeColumns : local ? localColumns : originalColumns
  assert.ok(Number.isFinite(duration) && duration > 0)
  assert.ok(/^[a-zA-Z0-9]+$/.test(arm))
  const cfg = scene(key)
  if (!['intact', 'separate', 'mid'].includes(arm)) cfg.cut[arm] = true
  const onset = arm === 'separate' ? 240 : arm === 'mid' ? 500 : Infinity
  const tag = JSON.stringify([model, key, arm, duration, cfg])
  const id = 'continuous-' + (probe ? 'probe-' : local ? 'motor-' : '') + key + '-' + arm
  const home = process.env.CYBER_REPRO_CHECKPOINTS ?? join(tmpdir(), 'cyber-repro-' + model.slice(0, 12))
  const checkpoint = join(home, id + '.v8.gz')
  const file = join(out, id + '.json')
  const createWorld = () => {
    const w = new ReproductivePair(cfg)
    if (local) w.male.reproductive.cord = new LocalCord()
    if (probe) installProbe(w)
    return w
  }
  const fresh = () => ({
    w: createWorld(),
    history: [],
    first: {},
    peak: {},
    extracellular: 0,
    breach: 0,
    delay: 0,
    cpu: 0,
    peakKiB: 0,
  })
  await mkdir(home, { recursive: true, mode: 0o700 })
  let obj
  if (smoke) obj = fresh()
  else {
    let finished
    try {
      finished = JSON.parse(await readFile(file, 'utf8'))
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
    if (finished) {
      assert.equal(finished.revision, model)
      assert.equal(finished.duration, duration)
      assert.deepEqual(finished.cfg, cfg)
      console.log('archived', id)
      return finished
    }
    try {
      obj = restoreTree(await readFile(checkpoint), fresh, tag)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      obj = fresh()
    }
  }
  const { w, history, first, peak } = obj,
    a = w.male,
    f = w.female,
    t = f.reproductive.tract,
    h = a.reproductive.store,
    l = w.link,
    v = a.reproductive.cord,
    c = f.brain.banc
  const start = performance.now(),
    u = process.cpuUsage(),
    prior = obj.delay,
    priorCpu = obj.cpu
  function update() {
    const use = process.cpuUsage(u)
    obj.cpu = priorCpu + (use.user + use.system) / 1e6
    obj.delay = prior + (performance.now() - start) / 1e3
    obj.peakKiB = max(obj.peakKiB, process.resourceUsage().maxRSS)
  }
  if (!history.length) history.push(point(w))
  let event = l.events.length,
    egg = t.eggs.length,
    n = t.spermReceived
  const audit = () => {
    assert.equal(obj.breach, 0)
    assert.equal(obj.extracellular, 0)
    t.check()
    assert.equal(h.sperm + t.spermReceived, h.initialSperm)
    assert.ok(h.residual >= 0 && h.residual < 1)
    assert.ok(abs(h.fluid + t.received - h.initialFluid) < 1e-9)
    assert.ok(w.interaction.penetration < 1e-6)
    for (const fly of w.flies) {
      const r = fly.reserves
      assert.ok(abs(fly.e - r.sugar - r.glycogen - r.lipid) < 1e-7)
      assert.ok(abs(fly.initial.energy - fly.e - fly.thermal.fluid.spentEnergy - r.eggs) < 1e-7)
      const fluid = fly.thermal.fluid
      assert.ok(
        abs((fly.initial.water - fly.thermal.water) * fly.thermal.waterCapacity * 1000 - fluid.evaporated) <
          1e-6,
      )
    }
  }
  while (w.ms < duration * 1000) {
    const dose = t.received
    w.stepPair(+(w.t >= onset))
    if (l.seal === 0) obj.extracellular += t.spermReceived - n + abs(t.received - dose)
    if (l.seal > 0 && (l.align <= 0.58 || l.separation >= 0.56 || l.close <= 0.85)) obj.breach++
    if (a.muscle.song > 0.2) first.song ??= w.t
    if (c.aperture > 0.46) first.open ??= w.t
    if (w.combs.grasp > 0.35) first.grasp ??= w.t
    if (v.population > 0.5) first.recruitment ??= w.t
    if (v.release > 0.5) first.release ??= w.t
    if (local) {
      if (v.request > 0.3) first.request ??= w.t
      peak.local = max(peak.local ?? 0, v.localGaba)
      peak.request = max(peak.request ?? 0, v.request)
      if (n > 0 && !l.engaged) first.separated ??= w.t
    }
    if (t.spermReceived > 0) first.sperm ??= w.t
    if (t.spermReceived > n) first.lastSperm = w.t
    if (t.stored > 0) first.stored ??= w.t
    if (t.spermReceived && !l.engaged && hypot(a.x - f.x, a.y - f.y, a.z - f.z) > 3) first.apart ??= w.t
    if (t.uterus) first.ovulation ??= w.t
    if (t.used > 0) first.fertilization ??= w.t
    if (f.reproductive.sensor.contact) first.contact ??= w.t
    if (t.eggs.length) first.deposition ??= w.t
    peak.cmu = max(peak.cmu ?? 0, c.contraction)
    peak.oviDN = max(peak.oviDN ?? 0, c.decision)
    peak.grasp = max(peak.grasp ?? 0, w.combs.grasp)
    peak.anterior = max(peak.anterior ?? 0, a.mech.tip)
    peak.ssft = max(peak.ssft ?? 0, v.ssft)
    peak.gap = max(peak.gap ?? 0, l.engaged ? l.separation : 0)
    const repeat = w.ms < 30000 || c.bend > 0.4 ? 100 : 2000
    if (
      w.ms % repeat === 0 ||
      event !== l.events.length ||
      egg !== t.eggs.length ||
      (n === 0 && t.spermReceived) ||
      w.t === duration
    )
      history.push(point(w))
    event = l.events.length
    egg = t.eggs.length
    n = t.spermReceived
    if (w.ms % 1000 === 0) audit()
    if (smoke && w.ms === 3000) {
      const twin = restoreTree(saveTree(obj, tag), fresh, tag)
      assert.ok(isDeepStrictEqual(twin, obj))
      const copy = restoreTree(saveTree(obj, tag), fresh, tag)
      for (let k = 0; k < 100; k++) {
        twin.w.stepPair()
        copy.w.stepPair()
      }
      assert.ok(isDeepStrictEqual(twin, copy))
      obj.comparison = twin.w
    }
    if (smoke && w.ms === 4000) {
      assert.ok(isDeepStrictEqual(obj.comparison, w))
      delete obj.comparison
    }
    if (!smoke && w.ms % (120 * 1000) === 0) {
      update()
      await atomic(checkpoint, saveTree(obj, tag))
      console.log(
        id,
        w.t,
        l.events.length,
        round(l.longest),
        round(l.seal),
        round(v.population),
        round(v.release),
        n,
        t.stored,
        t.ovulated,
        t.used,
        t.eggs.length,
        round(t.tension),
        round(c.decision),
        round(obj.cpu),
        round(obj.delay),
      )
    }
  }
  audit()
  update()
  const r = {
    id,
    revision: model,
    base,
    key,
    arm,
    cfg,
    duration,
    first,
    peak,
    link: l,
    store: h,
    tract: t,
    interactions: w.interaction,
    errors: { leak: obj.extracellular, breach: obj.breach },
    seconds: obj.delay,
    cpu: obj.cpu,
    peakKiB: obj.peakKiB,
    columns,
    history,
  }
  if (!smoke) {
    await atomic(file, JSON.stringify(r) + '\n')
    await rm(checkpoint, { force: true })
  }
  console.log(id, w.t, first, t.eggs.length, obj.cpu, obj.peakKiB)
  return r
}
const args = process.argv.slice(2)
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const key = args[0] ?? 'develop',
    arm = args[1] ?? 'intact',
    smoke = args.includes('--smoke')
  await run(
    key,
    arm,
    smoke ? 5 : Number(args.slice(2).find((x) => !x.startsWith('--')) ?? 4500),
    smoke,
    args.includes('--local'),
    args.includes('--probe'),
  )
}
