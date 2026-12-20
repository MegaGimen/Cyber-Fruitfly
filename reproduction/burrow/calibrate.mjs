// Fixed-position preparations. No sensory clamp is used in mobile trials.
import { Ovaries } from '../organs.mjs'
import { ReproductiveCircuit, Ovipositor } from '../oviposition.mjs'
import { ProbeCircuit, CompliantTip } from './probe.mjs'
import { preload } from '../presets.mjs'
import { reserves } from '../../endocrine/reserves.mjs'
import reference from '../../results/reproduction/surface-reference.json' with { type: 'json' }
import { mean } from '../../motor/connect.mjs'
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { max } = Math
const args = process.argv.slice(2)
const r = (v) => +v.toFixed(6)
export function sample(
  form,
  arm,
  params = {},
  virgin = false,
  dt = 0.01,
  history = true,
  Tip = CompliantTip,
) {
  const a = {
    e: 0.88,
    h: { akh: 0.24, load: 0, sp: 0 },
    thermal: { fluid: { spentEnergy: 0 } },
    life: 0,
    x: 0,
    y: 0,
    yaw: 0,
    z: 0,
  }
  const surface = { x: 0, y: 0, r: 7, compliance: 1, sucrose: 0, index: 0 }
  if (form === 'rim') {
    surface.x = 3
    surface.r = 3
  }
  if (form === 'rigid') surface.compliance = 0.05
  if (form === 'hardBack') surface.compliance = 0.05
  if (form === 'half') surface.compliance = 0.71
  if (form === 'sweet') surface.sucrose = 500
  if (form === 'air') a.z = 2
  const sites =
    form === 'hardBack'
      ? [
          { ...surface, x: 2, r: 1.66, compliance: 1 },
          { ...surface, x: -2, r: 1.66, index: 1 },
        ]
      : [surface]
  const old = arm === 'old'
  const cut = old || arm === 'intact' ? {} : { [arm]: true }
  const t = new Ovaries({ ripe: 1 }),
    c = old ? new ReproductiveCircuit() : new ProbeCircuit(params),
    tip = old ? new Ovipositor() : new Tip(params)
  reserves(a)
  const initial = preload(a, t, !virgin, cut)
  const historyRows = []
  let push = false,
    firstBend = null,
    firstPress = null,
    release = null,
    egg = null,
    repeated = null,
    n = 0,
    pre = 0,
    end = 0,
    peak = 0,
    phase = null
  for (let k = 1; k <= Math.round(24 / dt); k++) {
    const now = r(k * dt)
    a.life = initial + now
    t.advance(a, dt, cut)
    const s = tip.sense(a, sites, c, t, dt)
    c.step(s, a.h, cut, dt)
    const e = t.deposit(a, tip.contact, c.contraction, dt, cut)
    if (e) {
      egg = now
      phase = r(c.phase ?? 0)
    }
    if (c.bend > 0.8) firstBend ??= now
    if (!push && tip.z < 0) {
      n++
      firstPress ??= now
      push = true
      if (release !== null && !egg) repeated ??= now
    }
    if (push && tip.z > 0.28) {
      release ??= now
      push = false
      if (!egg) pre++
    }
    if (!egg && tip.z < 0) end += dt
    peak = max(peak, c.contraction)
    if (history && (k % Math.round(0.1 / dt) === 0 || e))
      historyRows.push(
        [
          now,
          c.bend,
          tip.z,
          tip.indent,
          s.uterinePressure,
          mean(c.oviIN),
          mean(c.oviEN),
          c.decision,
          c.contraction,
          c.biasI ?? 0,
          c.amplitude ?? 0,
          c.stroke ?? 0,
          tip.penetration ?? 0,
          t.expulsion,
          t.eggs.length,
        ].map(r),
      )
  }
  t.check()
  return {
    form,
    arm,
    params,
    virgin,
    dt,
    n,
    pre,
    firstBend,
    firstPress,
    release,
    egg,
    phase,
    repeated,
    end: r(end),
    peak: r(peak),
    history: historyRows,
  }
}
async function resistance() {
  const file = new URL('../../results/reproduction/burrow-resistance.json', import.meta.url)
  const grid = JSON.parse(
    await readFile(new URL('../../results/reproduction/burrow-force.json', import.meta.url)),
  )
  const ref = reference.behavior
  const gains = Array.from(new Set(grid.rows.map((x) => x.params.gain)))
  const viable = gains.filter((g) => {
    const tests = grid.rows.filter((x) => x.params.gain === g)
    return (
      tests.length === 3 &&
      tests.every((t) =>
        t.form === 'soft'
          ? t.egg !== null && !t.pre
          : t.egg === null && t.release > t.firstPress && t.repeated !== null,
      )
    )
  })
  const gain = Math.min(...viable)
  const rows = []
  for (const f of [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2]) {
    const resistance = r(ref.completeBurrowing.median * f)
    const q = sample('soft', 'intact', { gain, resistance }, false, 0.01, false)
    assert.ok(q.egg !== null)
    rows.push({ f, resistance, seconds: r(q.egg - q.firstPress), cycles: q.phase })
  }
  const goal = ref.completeBurrowing.median
  const best = rows.reduce((a, b) => (Math.abs(b.seconds - goal) < Math.abs(a.seconds - goal) ? b : a))
  const out = { viable, gain, goal, rows, best }
  if (args.includes('--check')) assert.deepEqual(JSON.parse(await readFile(file)), out)
  else await writeFile(file, JSON.stringify(out, null, 2) + '\n')
  console.log(out)
}
export async function run() {
  if (args.includes('--resistance')) return resistance()
  const early = args.includes('--early'),
    scan = early || args.includes('--scan'),
    file = new URL(
      '../../results/reproduction/burrow-' + (early ? 'sweep' : scan ? 'force' : 'clamp') + '.json',
      import.meta.url,
    )
  const rows = []
  const modes = scan
    ? ['soft', 'rim', 'hardBack']
    : ['soft', 'rim', 'hardBack', 'half', 'rigid', 'air', 'sweet']
  const gains = scan ? [0.25, 0.5, 1, 1.5, 2, 3, 4, 6] : [undefined]
  for (const gain of gains)
    for (const form of modes)
      for (const arm of scan
        ? ['intact']
        : [
            'old',
            'intact',
            'ascending',
            'ANXXX254',
            'ATB',
            'tractAfferents',
            'oviDN',
            'CMU',
            'rhythm',
            'premotorBridge',
          ]) {
        const row = sample(
          form,
          arm,
          gain == null
            ? {}
            : {
                gain,
                resistance: reference.behavior.completeBurrowing.median,
                ...(early ? { early: true } : {}),
              },
          false,
          0.01,
          !scan,
        )
        if (scan) row.params = { gain }
        rows.push(row)
        console.log(
          gain ?? '-',
          form,
          arm,
          row.firstBend,
          row.firstPress,
          row.release,
          row.repeated,
          row.egg,
          row.phase,
          row.pre,
        )
      }
  const result = {
    columns:
      't bend tipZ indent duct oviIN oviEN oviDN CMU ascendingI amplitude stroke penetration expulsion eggs'.split(
        ' ',
      ),
    rows,
  }
  if (args.includes('--check')) assert.deepEqual(result, JSON.parse(await readFile(file)))
  else await writeFile(file, JSON.stringify(result) + '\n')
}
if (process.argv[1] === new URL(import.meta.url).pathname) await run()
