// Experimental input is a change in ambient air velocity only. The pin
// holds a thorax off the ground. It has no access to any motoneuron.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
const [repo, out, mode = 'basic'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const sha = () => createHash('sha256')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { scene } = await load('survival3/layout')
const { types, mean } = await load('motor/connect')
const rows = [
  ['control', 0],
  ['low', 100],
  ['head', 300],
  ['tail', -300],
  ['noJO', 300, { JOwind: true }],
  ['noPower', 300, { ifm: true }],
  ['replay', 300],
]
if (mode === 'free') rows.push(['onFoot', 300, {}, true], ['floor', 0, {}, true])
if (mode === 'project')
  rows.push(
    ['noCollaterals', 300, { noWindCollaterals: true }],
    ['noCentral', 300, { noWindCentral: true }],
    ['noPeripheral', 300, { noWindPeripheral: true }],
  )
const { abs, max } = Math
const data = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  mode,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  paper: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5555410/',
  scope:
    '500 ms step as in the tether study. No reported local speed was assigned to the jet. Explore 0.1 and 0.3 m/s within the chamber limits. A rigid thorax at 5 mm with no external tarsal support approximates the tether. Whole-room air does not simulate nozzle turbulence. Counting unsupported altitude in the tether as flight is prohibited.',
  arms: {},
}
assert.ok(!data.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(data, null, 2) + '\n')
  renameSync(out + '.part', out)
}
function assay(name, speed, cut = {}, free = false) {
  const cfg = scene(1, 1, 'normal')
  cfg.boxes = []
  cfg.food = []
  cfg.events = []
  Object.assign(cfg.flies[0], { x: 0, y: 0, yaw: 0, z: free ? 0 : 5 })
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    p = a.body,
    b = a.brain,
    f = b.wings,
    t = a.thorax
  w.baseEnv = { ...w.baseEnv, windX: 0, windY: 0, gust: 0 }
  if (!free) {
    const original = a.mech.integrate
    function fixture() {
      Object.assign(a, { x: 0, y: 0, z: 5, vz: 0, yaw: 0, turn: 0, speed: 0 })
      Object.assign(p, { vx: 0, vy: 0, rot: 0 })
    }
    fixture()
    a.mech.foot = 0
    a.mech.clearance = 5
    a.mech.integrate = function (...args) {
      original.apply(this, args)
      fixture()
    }
  }
  const d = {
    name,
    free,
    speed,
    cut,
    peak: {},
    rows: [],
    times: {},
    maxError: 0,
    windMS: 0,
    sides: [0, 0],
    DLM: [0, 0, 0],
    DVM: [0, 0, 0],
    pinnedError: 0,
    spikes: [],
    support: [0, 0, 0],
  }
  const neural = sha(),
    motor = sha(),
    body = sha(),
    ant = sha()
  for (let i = 0; i < 250; i++) {
    const segment = i < 50 ? 0 : i < 100 ? 1 : 2
    const gust = segment === 1 && speed !== 0 ? -speed : 0
    w.baseEnv.windX = gust
    w.step()
    assert.equal(w.env.windX, gust)
    if (w.env.windX !== 0) d.windMS += 10
    if (!free)
      d.pinnedError = max(d.pinnedError, abs(a.z - 5), abs(a.x), abs(a.y), abs(p.vx), abs(p.vy), abs(a.vz))
    const sense = t.airflow
    if (t.airflow !== a.stimulus.windSense) throw Error('Antenna state is not shared')
    let dlm = 0,
      dvm = 0
    for (let k = 0; k < 10; k++)
      for (let h = 0; h < 24; h++) {
        if ((f.power.spikes[k] >> h) & 1) {
          if (types.ifm[h].startsWith('DLM')) dlm++
          else dvm++
          d.spikes.push([w.ms - 9 + k, h])
        }
      }
    d.DLM[segment] += dlm
    d.DVM[segment] += dvm
    d.support[segment] += a.stimulus.foot
    if (segment === 1) for (let j = 0; j < 2; j++) d.sides[j] += sense.deflection[j] / 50
    const v = {
      ms: w.ms,
      wind: w.env.windX,
      left: sense.deflection[0],
      right: sense.deflection[1],
      jo: max(...sense.jo),
      windIN: max(...sense.windIN),
      ant: max(...sense.ant),
      oa: b.environment.flight.oa,
      dn: b.environment.flight.driveMean,
      gf: max(...f.gf),
      long: max(...f.long),
      psi: max(...f.psi),
      raise: max(...f.raise),
      leg: b.environment.flight.legSignal,
      drive: max(...f.drive),
      boost: max(...f.boost),
      tonic: max(...f.ifm),
      onset: max(...f.onset),
      DLM: dlm,
      DVM: dvm,
      stroke: p.stroke,
      hz: p.frequency,
      force: a.mech.wingForce,
      z: a.z,
      foot: a.stimulus.foot,
    }
    d.columns ??= Object.keys(v)
    for (const [k, x] of Object.entries(v)) {
      assert.ok(Number.isFinite(x), k)
      d.peak[k] = max(d.peak[k] ?? -Infinity, x)
      if (x > 0) d.times[k] ??= w.ms
    }
    if (i % 10 === 0 || i === 49 || i === 50 || i === 99 || i === 100)
      d.rows.push(Object.values(v).map((x) => +x.toPrecision(7)))
    d.maxError = max(d.maxError, w.maxError)
    ant.update(JSON.stringify([w.ms, ...sense.deflection, ...sense.jo, ...sense.windIN]))
    neural.update(
      JSON.stringify([
        w.ms,
        ...b.environment.flight.drive,
        ...f.long,
        ...f.gf,
        ...f.psi,
        ...f.raise,
        ...f.drive,
        ...f.boost,
        ...f.ifm,
      ]),
    )
    motor.update(JSON.stringify([w.ms, ...f.power.spikes, ...f.jump]))
    body.update(JSON.stringify([w.ms, p.stroke, p.frequency, a.mech.wingForce, a.x, a.y, a.z]))
  }
  const sec = [0.5, 0.5, 1.5]
  d.DLMHz = d.DLM.map((x, j) => x / (10 * sec[j]))
  d.DVMHz = d.DVM.map((x, j) => x / (14 * sec[j]))
  d.ant = ant.digest('hex')
  d.neural = neural.digest('hex')
  d.motor = motor.digest('hex')
  d.body = body.digest('hex')
  d.flights = free ? t.air.total : null
  return d
}
const A = data.arms
for (const row of rows) {
  const d = (A[row[0]] = assay(...row))
  console.log(
    row[0],
    d.sides.map((x) => x.toFixed(3)),
    d.peak.jo,
    d.DLM,
    d.DVM,
    d.peak.stroke,
    d.neural.slice(0, 10),
  )
  save()
  global.gc?.()
}
data.checks = {
  version: clean() && git('rev-parse', 'HEAD') === data.gitHead,
  conservation: Object.values(A).every((d) => d.maxError < 1e-5),
  physical: Object.values(A).every((d) => !d.pinnedError && d.windMS === (d.speed ? 500 : 0)),
  unloaded: Object.values(A)
    .filter((d) => !d.free)
    .every((d) => d.support.every((x) => x === 0)),
  peripheral: A.head.peak.jo > 0 && A.head.ant !== A.control.ant && A.noJO.peak.jo === 0,
  replay: ['ant', 'neural', 'motor', 'body'].every((k) => A.replay[k] === A.head[k]),
  noPower: A.noPower.peak.stroke === 0,
}
data.response = {
  central: A.head.neural !== A.control.neural && A.head.neural !== A.noJO.neural,
  motor: A.head.motor !== A.control.motor && A.head.motor !== A.noJO.motor,
  elicited: A.head.DLM[0] === 0 && A.head.DLM[1] > A.control.DLM[1] && A.head.DLM[1] > A.noJO.DLM[1],
  sustained: A.head.DLM[2] > A.control.DLM[2] && A.head.DVM[2] > A.control.DVM[2] && A.head.peak.stroke > 0,
  transient: A.head.DLMHz[1] > A.head.DLMHz[2] && A.head.DLMHz[2] > 0,
}
data.complete = true
data.integrity = Object.values(data.checks).every(Boolean)
data.allPassed = data.integrity && Object.values(data.response).every(Boolean)
save()
console.log(data.checks, data.response)
if (!data.allPassed) process.exitCode = 1
