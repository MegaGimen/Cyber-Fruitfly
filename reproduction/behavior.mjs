// Real movements are measured from the freely integrated bodies. These
// functions do not feed the observer's distances, timestamps or grades
// back to either animal.
import { release } from './mating.mjs'
import { ReproductivePair } from './arena.mjs'
import { preload } from './bench.mjs'
import { revision } from './continuous.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { mean } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const { sin, cos, hypot, abs, max, min } = Math
const round = (a) => a.map((x) => +x.toFixed(5))
const pairNames =
  't mx my mz yaw1 fx fy fz yaw2 d visual P1 song ear open extrusion aSP22 contact combs seal MDN release'.split(
    ' ',
  )
const siteNames =
  't x y z up awake speed compliance sweetness extension tipX tipY tipZ indent current contraction eggIndex'.split(
    ' ',
  )
function tracking(cfg, duration) {
  const w = new ReproductivePair(cfg),
    a = w.male,
    f = w.female,
    l = w.link,
    b = a.brain,
    c = f.brain.banc
  const history = [],
    first = {},
    peak = { P1: 0, pip: 0, song: 0, open: 0, reject: 0, retina: 0, bend: 0, pressure: 0, alignment: 0 }
  const initial = hypot(a.x - f.x, a.y - f.y)
  let closing = 0,
    closest = initial,
    view = 0,
    contact = 0,
    grasp = 0,
    display = 0,
    together = 0,
    slow = 0
  for (let k = 1; k <= 100 * duration; k++) {
    const x = a.x,
      y = a.y,
      z = a.z,
      dx = f.x - x,
      dy = f.y - y,
      dz = f.z - z,
      d0 = hypot(dx, dy, dz)
    w.stepPair()
    const m = a.reproductive.engagement
    const d = hypot(a.x - f.x, a.y - f.y, a.z - f.z)
    const projected = ((a.x - x) * dx + (a.y - y) * dy + (a.z - z) * dz) / d0
    if (!first.near) {
      closing += projected
      closest = min(closest, d)
      if (d <= 2.46) first.near = w.t
    }
    const frontal = ((f.x - a.x) * cos(a.yaw) + (f.y - a.y) * sin(a.yaw)) / d
    const visible = frontal > cos(Math.PI / 6)
    view += 0.01 * visible
    if (b.P1 > 0.5) first.P1 ??= w.t
    if (a.muscle.song > 0.2) {
      first.song ??= w.t
      display += 0.01
    }
    if (f.stimulus.sound > 0.1) first.heard ??= w.t
    if (c.aperture > 0.46) first.open ??= w.t
    if (c.extrusion > 0.3) first.reject ??= w.t
    if (w.combs.grasp > 0.3) {
      first.grasp ??= w.t
      grasp += 0.01
    }
    if (c.aperture > 0.46 && w.combs.grasp > 0.3) together += 0.01
    if (w.interaction.paired) contact += 0.01
    if (f.speed < 0.5 && f.physical.support) slow += 0.01
    peak.P1 = max(peak.P1, b.P1)
    peak.pip = max(peak.pip, b.pip)
    peak.song = max(peak.song, a.muscle.song)
    peak.open = max(peak.open, c.aperture)
    peak.reject = max(peak.reject, c.extrusion)
    peak.retina = max(peak.retina, b.retina)
    peak.bend = max(peak.bend, m.curl)
    peak.pressure = max(peak.pressure, l.pressure)
    if (l.engaged) peak.alignment = max(peak.alignment, l.align)
    if (k % 5 === 0)
      history.push(
        round([
          w.t,
          a.x,
          a.y,
          a.z,
          a.yaw,
          f.x,
          f.y,
          f.z,
          f.yaw,
          d,
          b.retina,
          b.P1,
          a.muscle.song,
          f.stimulus.sound,
          c.aperture,
          c.extrusion,
          m.current,
          b.contact,
          w.combs.grasp,
          l.seal,
          mean(b.legs.mdn),
          b.release,
        ]),
      )
  }
  const approach = closing >= 1 && initial - closest >= 2 && first.near != null
  const pass = Boolean(
    approach && first.song && first.heard && first.grasp && together >= 0.01 && l.longest >= 0.05,
  )
  assert.equal(f.reproductive.tract.spermReceived, 0)
  return {
    cfg,
    duration,
    first,
    peak,
    initial,
    closest,
    closing,
    view,
    contact,
    grasp,
    display,
    together,
    slow,
    approach,
    pass,
    events: l.events,
    longest: l.longest,
    history,
  }
}
const social = []
for (const [j, seed] of [13397, 11902, 67261, 98711].entries()) {
  for (const side of [-1, 1]) {
    const d = [4.8, 6.7, 8.8, 11.4][j]
    const base = release(d, seed, side * (0.6 + 0.3 * j), side * 0.09)
    const arms = ['intact']
    if (j < 2 && side === (j ? 1 : -1))
      arms.push(
        'track',
        'P1',
        'pheromone',
        'song',
        'hearing',
        'aSP22',
        'sexCombs',
        'vpoDN',
        'preSP',
        'preSPR',
        'preReject',
        'restore',
      )
    for (const arm of arms) {
      const cfg = structuredClone(base)
      if (arm.startsWith('pre')) {
        cfg.female.preFluid = 1
        if (arm === 'preSPR') cfg.cut.SPR = true
        if (arm === 'preReject') cfg.cut.DNp13 = true
      } else if (arm !== 'intact' && arm !== 'restore') cfg.cut[arm] = true
      social.push({ seed, side, arm, cfg })
    }
  }
}
function freeFemale({ cfg, mated }, seconds) {
  const w = new ReproductivePair(cfg),
    a = w.female,
    c = a.brain.banc,
    { sensor, tract } = a.reproductive
  const initial = preload(a, tract, mated, cfg.cut),
    record = [],
    rows = cfg.substrates.map(() => ({ visited: 0, contact: 0, entry: null, committed: 0, maxCmu: 0 })),
    first = {}
  let peakBend = 0,
    maxCMU = 0
  for (let k = 1; k <= seconds * 100; k++) {
    w.stepPair()
    const s = a.stimulus
    for (const [i, p] of w.substrates.entries()) {
      const t = rows[i]
      if (a.z < 0.1 && hypot(a.x - p.x, a.y - p.y) < p.r) {
        t.visited += 0.01
        t.entry ??= w.t
      }
      if (sensor.contact?.index === i) {
        t.contact += 0.01
        t.maxCmu = max(t.maxCmu, c.contraction)
        if (c.bend > 0.8) t.committed += 0.01
      }
    }
    if (c.bend > 0.8) first.bend ??= w.t
    if (sensor.contact) first.touch ??= w.t
    if (tract.eggs.length) first.laid ??= w.t
    peakBend = max(peakBend, c.bend)
    maxCMU = max(maxCMU, c.contraction)
    if (k % 10 === 0 || first.laid === w.t)
      record.push(
        round([
          w.t,
          a.x,
          a.y,
          a.z,
          a.physical.support,
          a.sleep.wake,
          a.speed,
          s.compliance,
          s.siteSugar,
          c.bend,
          sensor.x,
          sensor.y,
          sensor.z,
          sensor.indent,
          c.decision,
          c.contraction,
          tract.eggs[0]?.site ?? -1,
        ]),
      )
  }
  tract.check()
  assert.ok(tract.eggs.length <= 1)
  const egg = tract.eggs[0] ?? null
  if (egg) {
    assert.ok(egg.fertilized === mated)
    assert.ok(rows[egg.site].contact > 0)
    const p = w.substrates[egg.site]
    assert.ok(hypot(p.x - egg.x, p.y - egg.y) <= p.r)
  }
  return {
    cfg,
    mated,
    seconds,
    initial,
    rows,
    first,
    egg,
    peakBend,
    maxCMU,
    retained: !!tract.uterus,
    used: tract.used,
    ovulated: tract.ovulated,
    record,
  }
}
const laying = []
for (const [j, seed] of [53417, 66427, 73781, 93469].entries())
  for (const side of [-1, 1]) {
    const arms = ['intact', 'same', 'virgin', 'mechanical']
    if (j === 0) arms.push('CMU', 'oviDN', 'premotorBridge', 'comparison', 'ATB', 'restore', 'noGround')
    for (const arm of arms) {
      const mated = arm !== 'virgin'
      const cut = {}
      if (['CMU', 'oviDN', 'premotorBridge', 'comparison', 'ATB'].includes(arm)) cut[arm] = true
      const cfg = {
        seed,
        cut,
        food: [],
        flies: [{ sex: 'F', x: 0, y: 0, yaw: [0.43, 2.44, -0.17, -2.76][j], energy: 0.86, water: 0.94 }],
        female: { ripe: 1 },
        substrates:
          arm === 'noGround'
            ? []
            : [
                { x: side * 15.1, y: 0, r: 15, compliance: 1, sucrose: 0 },
                {
                  x: -side * 15.1,
                  y: 0,
                  r: 15,
                  compliance: arm === 'mechanical' ? 0.05 : 1,
                  sucrose: ['mechanical', 'same'].includes(arm) ? 0 : 500,
                },
              ],
      }
      laying.push({ seed, side, arm, mated, cfg })
    }
  }
const args = process.argv.slice(2),
  sites = args.includes('--sites')
const trials = sites ? laying : social,
  columns = sites ? siteNames : pairNames
const out = fileURLToPath(
  new URL('../results/reproduction/' + (sites ? 'sites' : 'courtship') + '.json', import.meta.url),
)
let rows = []
if (args.includes('--resume')) {
  const old = JSON.parse(await readFile(out, 'utf8'))
  assert.equal(old.revision, revision)
  assert.deepStrictEqual(old.trials, trials)
  rows = old.rows
}
for (const [i, q] of trials.entries()) {
  if (rows[i]) continue
  const begin = performance.now()
  const z = sites ? freeFemale(q, 30) : tracking(q.cfg, 14)
  if (q.arm === 'restore') {
    const at = trials.findIndex((x) => x.seed === q.seed && x.side === q.side && x.arm === 'intact')
    const { secondsReal, peakKiB, ...prev } = rows[at]
    assert.equal(JSON.stringify(prev) === JSON.stringify(z), true)
  }
  z.secondsReal = (performance.now() - begin) / 1000
  z.peakKiB = process.resourceUsage().maxRSS
  rows.push(z)
  await writeFile(out + '.tmp', JSON.stringify({ revision, trials, columns, rows }) + '\n')
  await rename(out + '.tmp', out)
  console.log(
    i,
    q.seed,
    q.side,
    q.arm,
    ...(sites
      ? [
          z.egg?.site ?? '-',
          z.first.laid ?? '-',
          ...z.rows.map((r) => +r.visited.toFixed(2)),
          +z.maxCMU.toFixed(3),
        ]
      : [
          z.approach,
          z.pass,
          +z.longest.toFixed(2),
          +z.peak.P1.toFixed(3),
          +z.peak.reject.toFixed(3),
          +z.peak.open.toFixed(3),
        ]),
    +z.secondsReal.toFixed(1),
  )
}
