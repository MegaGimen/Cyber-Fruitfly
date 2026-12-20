// Log episodes only after the shared coupled-body step, without feeding
// classifications back to the nervous system or to Ovaries.deposit.
import { ReproductivePair } from '../arena.mjs'
import { preload } from '../presets.mjs'
import { revision } from '../continuous.mjs'
import { install } from './probe.mjs'
import { mean } from '../../motor/connect.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const test = args.includes('--held')
const hash = createHash('sha256').update(revision)
for (const f of [
  './sites.mjs',
  './probe.mjs',
  './afferents.json',
  '../presets.mjs',
  '../../results/reproduction/surface-reference.json',
])
  hash.update(await readFile(new URL(f, import.meta.url)))
const version = hash.digest('hex')
const url = (name) => new URL('../../results/reproduction/' + name + '.json', import.meta.url)
const file = url(test ? 'sites-held' : 'sites-repeat')
const baseline = JSON.parse(await readFile(url('sites')))
assert.equal(revision, baseline.revision)
assert.equal(baseline.trials.length, 46)
const presets = baseline.trials.filter((x) => x.seed === 53417 && x.arm === 'intact')
const trials = []
if (test) {
  for (const [i, seed] of [20387, 49957, 67427, 92317].entries())
    for (const q of presets)
      for (const arm of ['intact', 'ANXXX254', 'CMU', 'virgin', 'same']) {
        const cfg = structuredClone(q.cfg)
        cfg.seed = seed
        cfg.flies[0].yaw = [0.25, -2.32, 1.24, -0.87][i]
        cfg.cut = ['ANXXX254', 'CMU'].includes(arm) ? { [arm]: true } : {}
        for (const p of cfg.substrates) {
          p.x = Math.sign(p.x) * 14.4
          p.r = 14
          if (arm === 'same') p.sucrose = 0
        }
        trials.push({ cfg, arm, mated: arm !== 'virgin', seed, side: q.side })
      }
} else {
  trials.push(...baseline.trials)
  for (const q of presets)
    for (const arm of ['ascending', 'ANXXX254']) {
      const z = structuredClone(q)
      z.arm = arm
      z.cfg.cut = { [arm]: true }
      trials.push(z)
    }
}
const { hypot, max } = Math
const r = (x) => +x.toFixed(5)
const columns =
  't x y z yaw speed tipX tipY tipZ indent compliance sweetness oviIN oviEN oviDN bend CMU ppk bristle upI upE amplitude phase penetration expulsion eggSite'.split(
    ' ',
  )
const duration = test ? 60 : 30
const plan = { version, revision, columns, duration, trials }
let rows = []
if (args.includes('--resume')) {
  const { rows: completed, ...archive } = JSON.parse(await readFile(file))
  assert.deepEqual(archive, plan)
  rows = completed
}
function trial(q) {
  const w = install(new ReproductivePair(q.cfg))
  const a = w.female,
    { tract: t, sensor: tip } = a.reproductive,
    c = a.brain.banc
  const initial = preload(a, t, q.mated, q.cfg.cut)
  const subs = q.cfg.substrates.map((p) => ({
    visits: 0,
    contact: 0,
    complete: 0,
    first: null,
    firstTouch: null,
    beforeEgg: 0,
  }))
  const history = [],
    episodes = [],
    first = {}
  let active = null,
    retreats = 0,
    moved = 0,
    peak = 0,
    pre = null,
    travel = 0
  let x = a.x,
    y = a.y
  for (let k = 1; k <= duration * 100; k++) {
    const laid = t.eggs.length
    w.stepPair()
    const s = a.stimulus
    const egg = t.eggs.at(0)
    travel += hypot(a.x - x, a.y - y)
    x = a.x
    y = a.y
    if (c.bend > 0.8) first.bend ??= w.t
    peak = max(peak, c.contraction)
    let event = false
    if (!laid && !active && tip.z < 0) {
      const p = episodes.at(-1)
      active = {
        start: w.t,
        body: [r(x), r(y)],
        point: [r(tip.x), r(tip.y)],
        site: tip.contact?.index ?? null,
        phase: r(c.phase),
        release: null,
        egg: null,
      }
      if (p) {
        active.shift = r(hypot(tip.x - p.point[0], tip.y - p.point[1]))
        active.shiftBody = r(hypot(x - p.body[0], y - p.body[1]))
        if (active.shift >= 1) moved++
      }
      episodes.push(active)
      event = true
    }
    for (const [i, v] of w.substrates.entries()) {
      const u = subs[i]
      if (a.z < 0.1 && hypot(a.x - v.x, a.y - v.y) < v.r) {
        u.visits++
        u.first ??= w.t
        if (!laid) u.beforeEgg++
      }
      if (tip.contact?.index === i) {
        u.contact++
        u.firstTouch ??= w.t
        first.touch ??= w.t
      }
    }
    if (egg && !laid) {
      assert.ok(active && tip.contact && tip.contact.index === egg.site)
      const surface = w.substrates[egg.site]
      assert.ok(hypot(egg.x - surface.x, egg.y - surface.y) <= surface.r)
      assert.ok(hypot(egg.x - tip.x, egg.y - tip.y) < 1e-9)
      assert.equal(egg.fertilized, q.mated)
      active.egg = first.laid = w.t
      subs[egg.site].complete++
      active.cycles = r(c.phase - active.phase)
      pre = r(tip.penetration)
      event = true
    }
    if (active && tip.z > 0.28) {
      active.release = w.t
      active.endPhase = r(c.phase)
      if (!egg) retreats++
      active = null
      event = true
    }
    if (k % 10 === 0 || event) {
      const state = [
        w.t,
        x,
        y,
        a.z,
        a.yaw,
        a.speed,
        tip.x,
        tip.y,
        tip.z,
        tip.indent,
        s.compliance,
        s.siteSugar,
        mean(c.oviIN),
        mean(c.oviEN),
        c.decision,
        c.bend,
        c.contraction,
        mean(c.ppk),
        mean(c.bristle),
        c.biasI,
        c.biasE,
        c.amplitude,
        c.phase,
        tip.penetration,
        t.expulsion,
        egg?.site ?? -1,
      ]
      assert.equal(state.length, columns.length)
      assert.ok(state.every(Number.isFinite))
      history.push(state.map(r))
    }
  }
  t.check()
  assert.equal(t.ovulated, 1)
  assert.equal(t.used, +q.mated)
  assert.ok(t.eggs.length <= 1)
  return {
    initial,
    subs,
    episodes,
    retreats,
    moved,
    peak: r(peak),
    first,
    travel: r(travel),
    pre,
    egg: t.eggs.at(0) ?? null,
    retained: !!t.uterus,
    used: t.used,
    ovulated: t.ovulated,
    history,
  }
}
for (const [i, q] of trials.entries()) {
  if (i < rows.length) continue
  const t = performance.now(),
    usage = process.cpuUsage()
  const z = trial(q)
  if (q.arm === 'restore') {
    const index = trials.findIndex((x) => x.seed === q.seed && x.side === q.side && x.arm === 'intact')
    const { timing, ...data } = rows[index]
    assert.deepEqual(z, data)
  }
  const u = process.cpuUsage(usage)
  z.timing = {
    seconds: r((performance.now() - t) / 1000),
    cpu: r((u.user + u.system) / 1e6),
    peakKiB: process.resourceUsage().maxRSS,
  }
  rows.push(z)
  const tmp = new URL(file + '.tmp')
  await writeFile(tmp, JSON.stringify({ ...plan, rows }) + '\n')
  await rename(tmp, file)
  console.log(
    i,
    q.seed,
    q.side,
    q.arm,
    z.egg?.site ?? '-',
    z.first.laid ?? '-',
    z.episodes.length,
    z.retreats,
    z.moved,
    z.timing.cpu,
    z.timing.seconds,
  )
}
