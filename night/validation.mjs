// Independent confirmation. The outside program changes illumination by
// the prescribed clock only; all motor and sensory responses are continuous.
import { trial } from './assay.mjs'
import { opponent } from './model/opponent.mjs'
import { revision } from '../habitat/checkpoint.mjs'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { mean } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const { sin, cos, max, min, abs } = Math
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
export const daySeeds = [331177, 621732, 913181, 476773, 680642, 701749]
export const reserved = [30493, 42767, 55139, 78367, 82031, 99707]
export const designs = {
  room: { light: 1, seconds: 75 },
  day: { light: 1 },
  dark: {},
  noGate: { cut: { illuminationGate: true } },
  noLight: { cut: { L3: true } },
  noLanding: { cut: { landing: true } },
  noFlow: { cut: { blankSilenced: true } },
  noArista: { cut: { JOwind: true } },
  noCoupling: { cut: { windExcitation: true } },
  transition: { edge: 4 },
}
export const monitorLabels =
  'second x y z vz stroke force tonic flex starts support speed arrest airborne temperature contact vertical'.split(
    ' ',
  )
export const edgeLabels =
  'second airborne support vx vy vz speed yaw pitch freq stroke flex reach dim strain cue forwardUpwind'.split(
    ' ',
  )
const r = (x) => +x.toFixed(6)
export function measure(q, install = opponent) {
  const trace = [],
    light = [],
    start = process.cpuUsage()
  let next = 0,
    impacts = 0,
    roof = 0,
    wing = 0,
    brake = 0,
    peak = 0,
    control = 0
  const d = trial(q, install, (w, dt) => {
    const a = w.flies[0],
      f = a.brain.wings,
      b = a.body,
      t = a.thorax,
      m = a.mech
    const cue = a.stimulus.windSense ? mean(a.stimulus.windSense.vertical) : 0
    if (w.t >= next) {
      next += 0.1
      // Match the independent 100 ms reader in flight_life_report.
      const pt = [
        w.t,
        a.x,
        a.y,
        a.z,
        a.vz,
        b.stroke,
        m.wingForce,
        f.tonic,
        t.flex,
        t.air.total,
        a.physical.support,
        a.speed,
        f.arrest,
        +t.air.airborne,
        a.thermal.thorax,
        m.strike,
        f.vertical[0],
      ]
      assert.ok(pt.length === monitorLabels.length && pt.every(Number.isFinite))
      trace.push(pt.map((x) => +x.toFixed(4)))
    }
    if (q.edge != null && w.ms >= q.edge * 1000 - 300 && w.ms <= q.edge * 1000 + 500) {
      const pt = [
        w.t,
        +t.air.airborne,
        a.physical.support,
        b.vx,
        b.vy,
        a.vz,
        a.speed,
        a.yaw,
        b.pitch,
        b.frequency,
        b.stroke,
        t.flex,
        f.reach,
        a.stimulus.dim ?? 0,
        mean(f.wingCS),
        cue,
        b.vx * cos(a.yaw) + b.vy * sin(a.yaw),
      ]
      assert.ok(pt.length === edgeLabels.length && pt.every(Number.isFinite))
      light.push(pt.map(r))
    }
    if (m.firstImpact != null && m.firstImpact > 0) impacts++
    if (a.z > w.limits.z - 0.25) roof += dt
    if (m.wingForce > 0) wing += dt
    if (t.activeFlight && a.vz < 0 && m.wingForce > 9.81 * 0.98462147) brake += dt
    if (t.air.airborne) control += dt
    peak = max(peak, t.air.peak ?? 0, m.wingForce)
  })
  const u = process.cpuUsage(start)
  const { history, ...row } = d
  return {
    ...row,
    trace,
    light,
    impacts,
    roof: r(roof),
    powered: r(wing),
    brake: r(brake),
    airborne: r(control),
    maxForce: r(peak),
    cpu: (u.user + u.system) * 1e-6,
  }
}
export function plan(group, params, seeds = reserved) {
  const exp = designs[group]
  if (!exp) throw Error('unknown assay')
  const cases = []
  for (const seed of group === 'room' ? daySeeds : seeds)
    for (const gust of [0, 1]) {
      cases.push({
        seed,
        gust,
        temperature: 25,
        energy: 0.49,
        water: 0.94,
        params,
        light: 0,
        seconds: 150,
        ...exp,
      })
    }
  return cases
}
export async function signature() {
  const files = [
    'assay.mjs',
    'model/blank.mjs',
    'columns.json',
    'coupled.mjs',
    'model/impact.mjs',
    'impulse.json',
    'model/opponent.mjs',
    'power.json',
    'model/power.mjs',
    'model/strain.mjs',
    'model/wind.mjs',
    'vision.mjs',
    'arista.json',
    'validation.mjs',
    '../results/night/currents.json',
    '../results/night/pressure.json',
  ]
  const keys = { revision }
  for (const f of files) keys[f] = digest(await readFile(new URL(f, import.meta.url)))
  return keys
}
export async function evaluate(dir, group, params, install, hashes, seeds, tag) {
  await mkdir(dir, { recursive: true })
  const path = new URL(group + '.json', dir)
  const cases = plan(group, params, seeds)
  const header = { group, cases, monitorLabels, edgeLabels, hashes, tag }
  let rows = []
  if (process.argv.includes('--resume')) {
    try {
      const { rows: old, ...rest } = JSON.parse(await readFile(path))
      assert.deepEqual(header, rest)
      rows = old
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  for (const q of cases.slice(rows.length)) {
    const d = measure(q, install)
    rows.push(d)
    await writeFile(path.pathname + '.part', JSON.stringify({ ...header, rows }) + '\n')
    await rename(path.pathname + '.part', path)
    console.log(
      group,
      rows.length,
      q.seed,
      q.gust,
      d.started,
      d.landed,
      d.leg,
      d.slowing,
      d.resolved,
      d.repeat,
      d.clear,
      d.top,
      d.contact,
      r(d.maxImpact),
      d.edge?.flight,
      d.edge?.firstAfter,
      r(d.cpu),
    )
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2)
  const groups = argv.filter((x) => !x.startsWith('--'))
  const keys = await signature()
  if (argv.includes('--day-regression')) {
    // Known seeds; this can be run while choosing the wind weights from
    // the development set. No light-dependent wind current in these runs.
    await evaluate(
      new URL('../results/night/regression/', import.meta.url),
      'room',
      {},
      opponent,
      keys,
      daySeeds,
      'regression',
    )
  } else {
    const lock = JSON.parse(await readFile(new URL('freeze.json', import.meta.url)))
    assert.deepEqual(lock.hashes, keys)
    assert.deepEqual(lock.designs, designs)
    assert.ok(groups.length > 0)
    for (const group of groups)
      await evaluate(
        new URL('../results/night/' + lock.tag + '/', import.meta.url),
        group,
        lock.params,
        opponent,
        keys,
        lock.seeds,
        lock.tag,
      )
  }
}
