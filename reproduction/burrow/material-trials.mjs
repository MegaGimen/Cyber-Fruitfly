// A paired comparison of distal tract mechanics. Both versions receive
// identical inputs from release. No trajectory or history is injected.
import { ReproductivePair } from '../arena.mjs'
import { preload } from '../presets.mjs'
import { probeRevision } from '../continuous.mjs'
import { install } from './probe.mjs'
import { installTravel } from './transfer.mjs'
import { mean } from '../../motor/connect.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const path = (n) => new URL('../../results/reproduction/' + n + '.json', import.meta.url)
const before = JSON.parse(await readFile(path('sites-repeat')))
const held = args.includes('--held')
const sha = createHash('sha256').update(probeRevision)
for (const p of ['transfer.mjs', 'material-trials.mjs'])
  sha.update(await readFile(new URL(p, import.meta.url)))
const version = sha.digest('hex')
const file = path(held ? 'transfer-held' : 'transfer-repeat')
const seconds = held ? 60 : 30
const trials = []
if (!held) trials.push(...before.trials)
else
  for (const [i, seed] of [88127, 59999, 41057, 75193].entries()) {
    for (const u of before.trials.filter((x) => x.seed === 53417 && x.arm === 'intact')) {
      for (const arm of ['intact', 'virgin', 'CMU']) {
        const cfg = structuredClone(u.cfg)
        cfg.seed = seed
        cfg.flies[0].yaw = [0.73, -2.87, 2.51, -0.64][i]
        for (const p of cfg.substrates) {
          p.r = 18
          p.x = Math.sign(p.x) * 18.8
        }
        if (arm === 'CMU') cfg.cut.CMU = true
        trials.push({ seed, side: u.side, arm, mated: arm !== 'virgin', cfg })
      }
    }
  }
assert.equal(trials.length, held ? 24 : 50)
const plan = { version, baseline: before.version, columns: before.columns, seconds, trials }
let rows = []
if (args.includes('--resume')) {
  const { rows: previous, ...state } = JSON.parse(await readFile(file))
  assert.deepEqual(plan, state)
  rows = previous
}
const r = (x) => +x.toFixed(5)
function observe(q, advance) {
  const w = (advance ? installTravel : install)(new ReproductivePair(q.cfg))
  const a = w.female,
    c = a.brain.banc,
    { sensor: tip, tract: t } = a.reproductive
  const initial = preload(a, t, q.mated, q.cfg.cut)
  const history = []
  const first = {}
  const subs = q.cfg.substrates.map(() => ({ visits: 0, contact: 0, beforeEgg: 0 }))
  let depth = null,
    peak = 0
  for (let k = 1; k <= seconds * 100; k++) {
    const laid = t.eggs.length
    w.stepPair()
    const s = a.stimulus
    for (const [j, p] of w.substrates.entries()) {
      if (a.z < 0.1 && Math.hypot(a.x - p.x, a.y - p.y) < p.r) {
        subs[j].visits++
        if (!laid) subs[j].beforeEgg++
      }
    }
    if (tip.contact) {
      first.touch ??= w.t
      subs[tip.contact.index].contact++
    }
    if (c.bend > 0.8) first.bend ??= w.t
    const e = t.eggs.at(0)
    if (e && !laid) {
      first.laid = w.t
      assert.ok(tip.contact && tip.contact.index === e.site)
      assert.equal(e.fertilized, q.mated)
      assert.ok(tip.z < 0 && tip.indent > 0 && tip.penetration > 0)
      assert.equal(e.x, tip.x)
      assert.equal(e.y, tip.y)
      depth = { compression: tip.indent, advance: tip.penetration, z: tip.z, contraction: c.contraction }
    }
    peak = Math.max(peak, t.expulsion)
    if (k % 10 === 0 || (e && !laid)) {
      const v = [
        w.t,
        a.x,
        a.y,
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
        e?.site ?? -1,
      ]
      assert.ok(v.every(Number.isFinite))
      assert.equal(v.length, plan.columns.length)
      history.push(v.map(r))
    }
  }
  t.check()
  assert.equal(t.ovulated, 1)
  assert.equal(t.used, +q.mated)
  const egg = t.eggs.at(0) ?? null
  return { initial, first, subs, egg, depth, peak, history, used: t.used, retained: !!t.uterus }
}
for (let i = rows.length; i < trials.length; i++) {
  const begin = performance.now(),
    u = process.cpuUsage()
  const q = trials[i],
    b = held ? observe(q, false) : before.rows[i],
    a = observe(q, true)
  const until = Math.min(a.first.laid ?? Infinity, b.first.laid ?? Infinity)
  const prefix = (x) =>
    x.history
      .filter((t) => t[0] < until && Math.abs(t[0] * 10 - Math.round(t[0] * 10)) < 1e-6)
      .map((t) => t.slice(0, -2))
  const matched = prefix(b)
  assert.deepEqual(matched, prefix(a))
  const c = process.cpuUsage(u)
  const peakKiB = process.resourceUsage().maxRSS
  rows.push({
    a,
    ...(held ? { b } : {}),
    matched: matched.length,
    seconds: (performance.now() - begin) / 1e3,
    cpu: (c.user + c.system) / 1e6,
    peakKiB,
  })
  const temp = new URL(file + '.tmp')
  await writeFile(temp, JSON.stringify({ ...plan, rows }) + '\n')
  await rename(temp, file)
  console.log(i, q.seed, q.side, q.arm, b.first.laid ?? '-', a.first.laid ?? '-', matched.length)
}
