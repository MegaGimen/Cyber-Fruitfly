// Isolated flight-persistence experiment. A published direction of modulation,
// measured OA sensor kinetics and actual MaleCNS contacts do not determine
// the intervening gains. Compare both kinetics and four signal amplitudes.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'
import { pilotSeeds } from './protocols.mjs'
import { extractCircuit, FlightModulation } from '../../motor/maintenance.mjs'

const folder = new URL('../../results/world/', import.meta.url)
const file = new URL('maintenance.json', folder)
const read = async (path) => JSON.parse(await readFile(path))
const write = (path, value) => writeFile(path, JSON.stringify(value) + '\n')
const reference = (await read(new URL('duration.json', folder))).rows
const pilot = [495, ...pilotSeeds]
const independent = Array.from({ length: 6 }, (_, j) =>
  createHash('sha256')
    .update('Cyber-Fruitfly/0.4/PAM/' + j)
    .digest()
    .readUInt32LE(),
)
assert.equal(new Set([...pilot, ...independent]).size, 13)
const specs = []
for (const seed of [...pilot, ...independent]) {
  const held = independent.includes(seed)
  const settings = held
    ? [{ gain: 0 }, { gain: 1 }]
    : [
        { gain: 1 },
        { gain: 0 },
        { gain: 0.5 },
        { gain: 2 },
        { gain: 1, kinetics: 'electrical' },
        ...(seed === 495 ? ['OAMB', 'PAM', 'MBON'].map((block) => ({ gain: 1, block })) : []),
      ]
  for (const opt of settings)
    for (const space of ['floor', 'room'])
      specs.push({
        seed,
        scene: 4,
        tdt: true,
        grip: 'feedback',
        space,
        steps: 1200,
        held,
        kinetics: 'optical',
        block: null,
        ...opt,
      })
}
const tag = (t) => [t.seed, t.space, t.gain, t.block || t.kinetics].join('-')
const mean = (a) => a.reduce((sum, v) => sum + v, 0) / a.length
const columns = [
  'oaSpikes',
  'pamOccupancy',
  'mbonReduction',
  'returned',
  'unloaded',
  'drive',
  'downstream',
  'ground',
  'rigZ',
  'fluidZ',
  'upCos',
  'rim',
]
function run(engine, spec, anatomy) {
  const samples = []
  const peak = { binding: 0, disinhibition: 0, active: 0 }
  let integrator, bin
  const result = trial(
    engine,
    spec,
    (w, k) => {
      const a = w.flies[0],
        b = a.brain,
        f = b.environment.flight,
        u = b.wings,
        p = a.physical
      if (k % 5 === 1) bin = new Float64Array(columns.length)
      const x = integrator
      const signal = [
        x.previousSpikes,
        mean(x.pam),
        mean(x.release),
        mean(x.returned),
        u.unloaded,
        f.driveMean,
        mean(u.drive),
        +!!p.support,
        p.thZ,
        p.airForce[2],
        p.up,
        +!!p.rim,
      ]
      peak.binding = Math.max(peak.binding, ...x.pam)
      peak.disinhibition = Math.max(peak.disinhibition, ...x.release)
      peak.active = Math.max(peak.active, ...x.returned.map(Math.abs))
      for (let j = 0; j < signal.length; j++) {
        assert.ok(Number.isFinite(signal[j]))
        bin[j] += signal[j]
      }
      if (k % 5 === 0) samples.push(Array.from(bin, (v, j) => +(v / (j ? 5 : 1)).toFixed(6)))
    },
    {
      subframes: false,
      customize: (w) => {
        w.enclosed = spec.space === 'room'
      },
      setup: (w) => {
        const a = w.flies[0]
        integrator = new FlightModulation(a.cord.core, anatomy, spec)
        a.brain.environment.flight.maintenance = integrator
      },
    },
  )
  return { ...result, peak, samples }
}
function checkOne(r, s) {
  for (const [k, v] of Object.entries(s)) assert.equal(r[k], v)
  const a = r.animals[0]
  assert.equal(r.samples.length * 5, r.steps)
  assert.ok(!r.frontAdapt && !r.cut && !r.bodyOnly && a.cns.spikes > 0)
  assert.deepEqual(r.stimulus, [])
  assert.deepEqual(r.remaining, [])
  for (const row of r.samples) assert.ok(row.length === columns.length && row.every(Number.isFinite))
  assert.ok(r.peak.binding <= 1 + 1e-8 && r.peak.disinhibition <= 1 + 1e-8)
  assert.ok(r.peak.active <= r.gain + 1e-7)
  assert.equal(Math.round(r.samples.reduce((q, t) => q + t[11] * 5, 0)), a.rimTicks)
  if (r.space === 'floor') assert.equal(a.rimTicks, 0)
  if (!r.gain || r.block) {
    assert.equal(r.peak.active, 0)
    if (!r.held) {
      const old = reference.find((t) => t.space === r.space && t.seed === r.seed)
      assert.equal(r.poseDigest, old.poseDigest)
      assert.deepEqual(a, old.animals[0])
    }
  }
  if (r.block === 'OAMB') assert.equal(r.peak.binding, 0)
  if (r.block === 'OAMB' || r.block === 'PAM') assert.equal(r.peak.disinhibition, 0)
}
function check(out) {
  const { rows, anatomy } = out
  assert.equal(rows.length, specs.length)
  assert.deepEqual(out.columns, columns)
  assert.equal(anatomy.groups.pam.length, 34)
  assert.equal(anatomy.groups.mbon.length, 9)
  assert.equal(anatomy.groups.relay.length, 57)
  const count = (key) => anatomy.paths[key].reduce((n, e) => n + e[2], 0)
  assert.equal(count('oa'), 34)
  assert.equal(count('pam'), 377)
  rows.forEach((r, i) => checkOne(r, specs[i]))
  for (const held of [false, true])
    for (const space of ['floor', 'room']) {
      const group = rows.filter(
        (r) =>
          r.space === space &&
          r.held === held &&
          r.kinetics === 'optical' &&
          !r.block &&
          [0, 1].includes(r.gain),
      )
      const total = (gain) =>
        group.filter((r) => r.gain === gain).reduce((v, r) => v + r.animals[0].airTicks, 0) / 100
      console.log(held ? 'new' : 'pilot', space, 'seconds airborne, control / gain 1', total(0), total(1))
    }
}
if (process.argv.includes('--list')) console.log(specs.map(tag).join(' '))
else if (process.argv.includes('--check')) check(await read(file))
else {
  const store = process.env.TRIAL_DIR
  const subset = process.argv.slice(2).filter((t) => !t.startsWith('--'))
  const collect = process.argv.includes('--collect')
  if (store) await mkdir(store, { recursive: true })
  assert.ok(!subset.length || (store && !collect))
  const engine = await loadRuntime(true)
  const anatomy = extractCircuit(engine.graph)
  const rows = []
  for (const s of subset.length ? subset.map((n) => specs.find((t) => tag(t) === n)) : specs) {
    assert.ok(s)
    const path = store && resolve(store, tag(s) + '.json')
    let r
    if (path && (collect || process.argv.includes('--resume'))) {
      try {
        r = await read(path)
      } catch (e) {
        if (e.code !== 'ENOENT' || collect) throw e
      }
    }
    if (!r) {
      assert.ok(!collect)
      r = run(engine, s, anatomy)
      if (path) await write(path, r)
    }
    checkOne(r, s)
    const a = r.animals[0]
    rows.push(r)
    console.log(
      tag(s),
      'air',
      a.airTicks,
      'flights',
      a.takeoffs,
      'inverted',
      a.invertedTicks,
      'peak',
      r.peak.active.toFixed(3),
    )
  }
  if (!subset.length) {
    const bodyIds = Object.fromEntries(
      Object.entries(anatomy.groups).map(([g, idx]) => [g, idx.map((i) => engine.graph.ids[i])]),
    )
    const result = { columns, anatomy: { ...anatomy, bodyIds }, rows }
    check(result)
    await write(file, result)
  }
}
