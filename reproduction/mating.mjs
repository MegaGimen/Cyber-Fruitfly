// Full freely moving pair, 100 Hz CNS and 1 ms thorax in physical seconds.
// Interventions are tied to the laboratory clock, never to the outcome.
import assert from 'node:assert/strict'
import { writeFile, rename } from 'node:fs/promises'
import { ReproductivePair } from './arena.mjs'
import { fileURLToPath } from 'node:url'
const { max, abs, hypot } = Math
export function release(distance, seed, offset = 0, angle = 0, arm = 'intact') {
  const cut = arm === 'intact' || arm === 'separate' ? {} : { [arm]: true }
  return {
    seed,
    cut,
    food: [],
    flies: [
      { sex: 'M', x: -distance, y: offset, yaw: angle, energy: 0.89, water: 0.94 },
      { sex: 'F', x: 0, y: 0, yaw: 0, energy: 0.86, water: 0.94 },
    ],
    female: { ripe: 3 },
  }
}
const cols =
  'time mx my fx fy P1 song sound open pC2 reject aSP22 terminalMN combs clasp pressure vCrz ssft outlet release gap alignment sperm fluid SP storage lost free maleE femaleE maleWater femaleWater CaMKII cAMP tauCDN suppression gain'.split(
    ' ',
  )
function engageMean(a, name) {
  const x = a.reproductive.cord?.[name]
  return x ? x.reduce((n, q) => n + q, 0) / x.length : 0
}
function sample(w) {
  const [a, f] = w.flies,
    l = w.link,
    b = a.brain,
    eng = a.reproductive.engagement,
    t = f.reproductive.tract,
    v = f.reproductive.valve,
    h = a.reproductive.store
  const q = [
    w.t,
    a.x,
    a.y,
    f.x,
    f.y,
    b.P1,
    a.muscle.song,
    f.brain.sound,
    v.open,
    v.pulse,
    v.extension,
    eng.current,
    eng.unit,
    w.combs.grasp,
    l.clasp,
    b.pressure,
    b.vCrz,
    b.ssft,
    h.outlet,
    b.release,
    l.separation,
    l.align,
    t.spermReceived,
    t.received,
    f.h.sp,
    t.stored,
    t.lost,
    t.free,
    a.e,
    f.e,
    a.thermal.water,
    f.thermal.water,
    engageMean(a, 'calmodulin'),
    engageMean(a, 'camp'),
    a.reproductive.cord?.tau ?? 0,
    a.reproductive.cord?.suppression ?? 0,
    a.reproductive.cord?.gate ?? 0,
  ]
  assert.equal(q.length, cols.length)
  assert.ok(q.every(Number.isFinite))
  return q.map((x) => +x.toFixed(6))
}
export async function assay(cfg, arm, duration, name = null) {
  const w = new ReproductivePair(cfg)
  const [a, f] = w.flies,
    l = w.link,
    eng = a.reproductive.engagement,
    t = f.reproductive.tract,
    h = a.reproductive.store
  const result = {
    cfg,
    arm,
    duration,
    columns: cols,
    history: [],
    peak: {},
    first: {},
    link: l,
    leak: 0,
    alignmentError: 0,
    postBreakTransfer: 0,
    integral: 0,
  }
  const { history, peak, first } = result
  const started = performance.now()
  let ev = 0
  for (let k = 1; k <= duration * 100; k++) {
    const shear = arm === 'separate' && k >= 24000 ? 1 : 0
    const n = t.spermReceived,
      dose = t.received
    w.stepPair(shear)
    const locked = l.engaged && l.seal > 0
    if (!locked) result.leak += t.spermReceived - n + abs(t.received - dose)
    if (shear) result.postBreakTransfer += t.spermReceived - n
    if (locked && (l.align <= 0.58 || l.separation >= 0.56 || l.close <= 0.85)) result.alignmentError++
    result.integral += l.seal * 0.01
    if (a.brain.vCrz > 0.5) first.recruitment ??= w.t
    if (a.muscle.song > 0.2) first.song ??= w.t
    if (f.reproductive.valve.open > 0.46) first.open ??= w.t
    if (w.combs.grasp > 0.35) first.grasp ??= w.t
    if (t.spermReceived > 0) first.sperm ??= w.t
    if (t.spermReceived > n) first.lastSperm = w.t
    if (a.brain.release > 0.5) first.release ??= w.t
    if (t.spermReceived && !locked && hypot(a.x - f.x, a.y - f.y, a.z - f.z) > 3) first.apart ??= w.t
    peak.ssft = max(peak.ssft ?? 0, a.brain.ssft)
    peak.curl = max(peak.curl ?? 0, eng.curl)
    peak.release = max(peak.release ?? 0, a.brain.release)
    if (
      k % 100 === 0 ||
      (k < 400 && k % 5 === 0) ||
      l.events.length !== ev ||
      (t.spermReceived !== n && n === 0)
    ) {
      history.push(sample(w))
      ev = l.events.length
    }
    if (k % 100 === 0) {
      t.check()
      assert.equal(h.initialSperm, h.sperm + t.spermReceived)
      assert.ok(abs(h.initialFluid - h.fluid - t.received) < 1e-10)
    }
    if (k % 6000 === 0) {
      console.log(
        name,
        w.t,
        l.first,
        l.longest.toFixed(1),
        l.broken,
        t.spermReceived,
        t.stored,
        a.brain.vCrz.toFixed(3),
        a.brain.ssft.toFixed(3),
        a.brain.release.toFixed(3),
        ((performance.now() - started) / 1000).toFixed(1),
      )
    }
  }
  t.check()
  assert.equal(result.leak, 0)
  assert.equal(result.alignmentError, 0)
  assert.equal(result.postBreakTransfer, 0)
  Object.assign(result, {
    store: h,
    tract: t,
    comb: { peak: w.combs.peak, time: w.combs.time },
    contact: w.interaction,
    seconds: (performance.now() - started) / 1000,
    peakKiB: process.resourceUsage().maxRSS,
  })
  if (name) {
    const path = fileURLToPath(new URL('../results/reproduction/' + name + '.json', import.meta.url))
    await writeFile(path + '.tmp', JSON.stringify(result) + '\n')
    await rename(path + '.tmp', path)
  }
  return result
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dev = process.argv.includes('--dev')
  const seed = dev ? 4119 : 84971
  const arm = process.argv.find((k) => k.startsWith('--arm='))?.slice(6) ?? 'intact'
  assert.ok(
    [
      'intact',
      'separate',
      'vCrz',
      'ssft',
      'duct',
      'genitalPiezo',
      'clasper',
      'copGABA',
      'CRN',
      'homolog',
      'CDN',
      'cAMP',
      'highCaMKII',
      'highCDN',
      'ductProjection',
      'cdnMotor',
    ].includes(arm),
  )
  const cfg = dev ? release(3, seed, 0, 0, arm) : release(5, seed, -0.48, 0.04, arm)
  const previous = process.argv.includes('--aggregate')
  if (previous) cfg.aggregate = true
  const x = await assay(cfg, arm, 1380, 'mating-' + (dev ? 'dev-' : '') + (previous ? 'aggregate' : arm))
  console.log(x.first, x.peak, x.tract.spermReceived, x.leak)
}
