// Clamped organ, pressure and substrate experiments. No intact adult is
// given a clamp in the paired or free-search experiments.
import { AbdominalCord } from './abdominal.mjs'
import { SeminalStore, Ovaries, parameters } from './organs.mjs'
import { ReproductiveCircuit, Ovipositor } from './oviposition.mjs'
import { CourtshipFilter } from './engagement.mjs'
import { reserves } from '../endocrine/reserves.mjs'
import { mean } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
import { writeFile, readFile } from 'node:fs/promises'
const { abs, min, max } = Math
const rounded = (x) => +x.toFixed(7)
const fmt = (a) => a.map(rounded)
const destination = new URL('../results/reproduction/bench.json', import.meta.url)
const body = () => ({
  e: 0.88,
  h: { akh: 0.24, load: 0, sp: 0 },
  thermal: { fluid: { spentEnergy: 0 } },
  life: 0,
  x: 0,
  y: 0,
  yaw: 0,
  z: 0,
})
function pressure(mode, dt = 0.05) {
  const cord = new AbdominalCord(),
    a = body(),
    track = new Ovaries({ ripe: 1 }),
    s = new SeminalStore()
  const cut = { [mode]: true }
  const end = 1800,
    interruption = mode === 'early' ? 240 : mode === 'partial' ? 490 : end + 2
  const r = {
    mode,
    dt,
    end,
    interruption: interruption > end ? null : interruption,
    first: null,
    full: null,
    unlocked: null,
    signal: null,
    after: 0,
    pulse: 0,
    tau: [],
    trace: [],
  }
  for (let i = 1; i <= Math.round(end / dt); i++) {
    const t = i * dt
    const p = +(t < interruption)
    // Identical 5 s pressure-independent excitatory stimulus at two
    // different phases. The neural module never sees t.
    const stimulate = mode === 'challenge10' ? 600 : mode === 'challenge15' ? 900 : Infinity
    const probe = t >= stimulate && t < stimulate + 5
    cord.step(p, probe ? 0.75 : 0, cut, dt)
    a.life = t
    track.advance(a, dt, cut)
    const n = s.move(track, p, cord.ssft, dt, cut)
    if (!p) r.after += n
    if (t >= stimulate && t < stimulate + 10) r.pulse = max(r.pulse, cord.activity)
    if (cord.population > 0.5) r.signal ??= t
    if (n > 0) r.first ??= t
    if (!s.sperm) r.full ??= t
    if (cord.release > 0.3) r.unlocked ??= t
    if (i % Math.round(300 / dt) === 0) r.tau.push(rounded(cord.tau))
    if (i % Math.round(15 / dt) === 0)
      r.trace.push(
        fmt([
          t,
          p,
          mean(cord.calmodulin),
          mean(cord.camp),
          cord.population,
          cord.ssft,
          cord.kinase,
          cord.tau,
          cord.activity,
          cord.suppression,
          cord.release,
          s.ejected,
          track.stored,
        ]),
      )
  }
  track.check()
  assert.equal(track.spermReceived + s.sperm, s.initialSperm)
  assert.equal(r.after, 0)
  assert.ok(s.residual >= 0 && s.residual < 1 && abs(track.received + s.fluid - 1) < 1e-9)
  return { ...r, total: s.ejected, stored: track.stored, fluid: track.received }
}
function eggTimeline(key, cut = {}) {
  const a = body(),
    tract = new Ovaries({ ripe: 3 })
  reserves(a)
  if (key !== 'virgin') tract.receive(key === 'noSperm' ? 0 : 4000, 1, cut)
  let first = null,
    stock = 0
  for (let i = 1; i <= 7200; i++) {
    a.life = i
    tract.advance(a, 1, cut)
    if (!first && tract.uterus) {
      first = i
      stock = tract.stored
    }
  }
  tract.check()
  return {
    key,
    cut,
    ovulation: first,
    storedAtOvulation: stock,
    egg: tract.uterus,
    used: tract.used,
    stored: tract.stored,
    free: tract.free,
    lost: tract.lost,
    oa: tract.OA,
    sp: a.h.sp,
  }
}
function maturation(arm) {
  const a = body(),
    t = new Ovaries({ developing: [0], reserveProtein: arm === 'noProtein' ? 0 : 2 })
  reserves(a)
  // Clamp nutrition to test transport, not 86 h of survival.
  const initial = a.e
  let first = null
  const cut = { [arm]: true, ovulation: true }
  for (let sec = 60; sec <= 87 * 3600; sec += 60) {
    a.life = sec
    t.advance(a, 60, cut)
    if (t.matured > 0) first ??= sec
  }
  t.check()
  assert.ok(abs(initial - a.e - t.provisioned) < 1e-8 && abs(a.reserves.eggs - t.provisioned) < 1e-9)
  return { arm, hours: first == null ? null : first / 3600, ripe: t.ripe, energy: t.provisioned }
}
export function preload(a, t, mated, cut = {}) {
  t.receive(mated ? 4000 : 0, mated ? 1 : 0, cut)
  for (let i = 0; i < 7200 && t.tension < 1; i++) {
    a.life++
    t.advance(a, 1, cut)
  }
  assert.ok(t.uterus && t.tension === 1)
  t.check()
  return a.life
}
function coupon(mated, mode) {
  const j = mode === 'sweet' ? 500 : 0
  const compliance = mode === 'rigid' ? 0.05 : mode === 'medium' ? 0.71 : 1
  const pad = [{ x: 0, y: 0, r: 8, compliance, sucrose: j, index: 0 }]
  const a = body(),
    t = new Ovaries({ ripe: 1 }),
    c = new ReproductiveCircuit(),
    tip = new Ovipositor()
  reserves(a)
  const cut = { [mode]: true }
  const initial = preload(a, t, mated, cut)
  let peak = 0,
    ejected = null,
    ext = 0,
    peakBridge = 0,
    peakV = 0
  const trace = []
  for (let k = 1; k <= 1800; k++) {
    a.life = initial + k * 0.01
    t.advance(a, 0.01, cut)
    if (mode === 'air') a.z = 1
    const sensation = tip.sense(a, pad, c, t)
    c.step(sensation, a.h, cut)
    const x = t.deposit(a, tip.contact, c.contraction, 0.01, cut)
    peak = max(peak, c.contraction)
    ext = max(ext, tip.angle)
    peakBridge = max(peakBridge, mean(c.interneuron))
    peakV = max(peakV, c.decision)
    if (k % 25 === 0 || x)
      trace.push(
        fmt([
          k * 0.01,
          a.h.sp,
          a.h.load,
          mean(c.spsn),
          mean(c.sag),
          mean(c.pC1),
          mean(c.oviIN),
          mean(c.oviEN),
          c.decision,
          tip.angle,
          tip.indent,
          mean(c.interneuron),
          ...c.cmu,
          c.contraction,
        ]),
      )
    if (x) {
      ejected = x
      assert.ok(x.fertilized === mated && x.depositedAt > x.ovulatedAt && tip.contact && tip.z < 0)
      break
    }
  }
  t.check()
  return {
    mated,
    mode,
    initial,
    ejected,
    retained: !!t.uterus,
    peak,
    ext,
    peakBridge,
    peakV,
    contactSeconds: tip.contactSeconds,
    trace,
  }
}
function conflict(mode, frequency) {
  const x = new CourtshipFilter()
  const b = { P1: 1, pip: 0.82 },
    f = { lick: 0, curl: frequency, pressure: 0, an: new Float64Array(10) }
  const c = { [mode]: true }
  let before = 0,
    peak = 0
  for (let i = 0; i < 1000; i++) {
    if (i === 850) before = b.P1
    x.step(b, f, { expansion: i >= 850 && i < 888 ? 0.68 : 0 }, c, 0.01)
    peak = max(peak, x.serotonin)
  }
  return { mode, feedback: frequency, before, peak, P1: b.P1, pip: b.pip, progress: x.progress }
}
function bench() {
  const trials = [
    'intact',
    'vCrz',
    'ssft',
    'duct',
    'ductProjection',
    'cAMP',
    'recurrence',
    'highCaMKII',
    'lowCaMKII',
    'CDN',
    'highCDN',
    'lowCDN',
    'crzGain',
    'cdnMotor',
    'homolog',
    'early',
    'partial',
    'challenge10',
    'challenge15',
    'restore',
  ]
  const assays = trials.map((x) => pressure(x))
  const reference = pressure('intact', 0.01)
  const r = Object.fromEntries(assays.map((q) => [q.mode, q]))
  assert.deepEqual({ ...r.restore, mode: 'intact' }, r.intact)
  assert.ok(r.intact.signal > 280 && r.intact.signal < 420)
  assert.ok(r.intact.first > r.intact.signal && r.intact.first < 600 && r.intact.total === 4000)
  assert.ok(r.intact.unlocked > r.intact.full && r.intact.unlocked < 1500)
  for (const name of ['vCrz', 'ssft', 'duct', 'cAMP', 'ductProjection', 'early'])
    assert.equal(r[name].total, 0)
  assert.ok(r.partial.total > 0 && r.partial.total < 4000)
  for (const name of ['CDN', 'cdnMotor', 'vCrz', 'highCDN']) assert.equal(r[name].unlocked, null)
  for (const k of ['signal', 'first', 'full', 'unlocked']) assert.ok(abs(reference[k] - r.intact[k]) < 1)
  assert.ok(r.challenge15.pulse > r.challenge10.pulse)
  const release = [
    'virgin',
    'mated',
    'noSperm',
    'storage',
    'releaseSperm',
    'fertilization',
    'ovulation',
    'SP',
    'SPR',
    'ovulin',
    'tractOA',
    'Lgr3',
  ].map((k) => eggTimeline(k, { [k]: true }))
  const order = Object.fromEntries(release.map((q) => [q.key, q]))
  assert.ok(order.mated.ovulation < order.virgin.ovulation)
  assert.ok(order.virgin.egg && !order.virgin.egg.fertilized && order.mated.egg.fertilized)
  for (const k of ['noSperm', 'storage', 'releaseSperm', 'fertilization'])
    assert.ok(order[k].egg && !order[k].egg.fertilized)
  assert.ok(!order.ovulation.egg)
  const growth = ['intact', 'maturation', 'noProtein'].map(maturation)
  assert.equal(growth[0].hours, parameters.development / 3600)
  assert.ok(growth.slice(1).every((x) => !x.ripe))
  const sites = []
  for (const mated of [false, true]) {
    for (const k of [
      'intact',
      'medium',
      'sweet',
      'rigid',
      'air',
      'ntOnly',
      'CMU',
      'ATB',
      'tractAfferents',
      'descendingBridge',
      'premotorBridge',
      'oviDN',
      'oviEN',
      'relay',
      'substrate',
      'pC1',
      'oviIN',
      'restore',
    ])
      sites.push(coupon(mated, k))
    const own = Object.fromEntries(sites.filter((x) => x.mated === mated).map((x) => [x.mode, x]))
    assert.deepEqual({ ...own.restore, mode: 'intact' }, own.intact)
    assert.ok(own.intact.ejected)
    for (const k of ['CMU', 'premotorBridge', 'oviDN', 'relay', 'air', 'rigid', 'substrate'])
      assert.ok(own[k].retained)
  }
  const threats = ['intact', 'Dop2R', 'PPM12', 'LC16', 'PMPD', 'shadowRelay', 'noDiffusion', 'HTR'].flatMap(
    (k) => [conflict(k, 0), conflict(k, 1)],
  )
  return {
    cordColumns: 'time pressure CaMKII cAMP Crz ssft kinase tau CDN suppression release sperm stored'.split(
      ' ',
    ),
    assays,
    reference,
    growth,
    release,
    siteColumns:
      'time SP tension SPSN SAG pC1 oviIN oviEN oviDN angle indentation relay CMU0 CMU1 contraction'.split(
        ' ',
      ),
    sites,
    threats,
  }
}
if (import.meta.url === new URL('file://' + process.argv[1]).href) {
  const x = bench(),
    data = JSON.stringify(x) + '\n'
  if (process.argv.includes('--check')) assert.equal((await readFile(destination, 'utf8')) === data, true)
  else await writeFile(destination, data)
  console.log(
    x.assays.length,
    'clamps;',
    x.release.length,
    'organ conditions;',
    x.sites.length,
    'substrate probes;',
    x.threats.length,
    'conflicts',
  )
}
