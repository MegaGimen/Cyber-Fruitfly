// Factorial ablations. Local DM5 readout and full CNS motor feedback are
// independent. Only perturb neurons or connections, never the actuators.
import { loadRuntime, createPhysical } from './node.mjs'
import { writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import dm from '../../motor/dm5.json' with { type: 'json' }
import water from '../../motor/water.json' with { type: 'json' }
import motor from '../../motor/projections.json' with { type: 'json' }
import feeding from '../../endocrine/feeding.json' with { type: 'json' }
const { groups: g } = motor
const populations = {
  ORN_DM5: dm.src,
  DM5_lPN: dm.dst,
  DNa02: g.walkDN.slice(0, 2),
  DNg13: g.walkDN.slice(2),
  legMN: g.legMN,
  LB3a: water.groups.water,
  waterRelay: water.groups.relay,
  MN9: g.proboscis.filter((i) => motor.cells[i][1] === 'MN9'),
  ISN: feeding.male.isn,
  BiT: feeding.male.prwIn,
}
const engine = await loadRuntime(true),
  rows = []
for (let i = 0; i < dm.body.length; i++) assert.equal(engine.graph.ids[[...dm.src, ...dm.dst][i]], dm.body[i])
const file = new URL('../../results/world/causal.json', import.meta.url)
const sum = (x) => x.reduce((a, b) => a + b, 0)
function trial(id, seed, variant, sign) {
  const local = id === 20 ? 'waterRelay' : 'localDM5'
  const w = createPhysical(engine, id, seed, {
    tdt: true,
    frontAdapt: true,
    initialEnergy: id === 20 ? 0.58 : 0.85,
    customize(w) {
      if (id === 24) for (const f of w.food) f.y *= sign
      if (variant === 'local' || variant === 'both') w.cut[local] = true
      if (variant === 'cordOut' || variant === 'both') w.cut.cordOut = true
      if (variant === 'afferentOnly') w.cut.afferentOnly = true
      if (variant === 'isnBiT') w.cut.isnBiT = true
    },
  })
  const a = w.flies[0],
    n = a.cord.core,
    b = a.brain
  if (variant === 'silencePN') for (const i of dm.dst) n.silent[i] = 1
  const count = Object.fromEntries(Object.keys(populations).map((k) => [k, 0]))
  const record = {
    id,
    seed,
    sign,
    variant,
    steps: id === 20 ? 100 : 220,
    firstWater: null,
    firstFood: null,
    count,
    series: [],
  }
  const hash = createHash('sha256')
  let food = 0
  try {
    for (let k = 1; k <= record.steps; k++) {
      w.step()
      const d = a.thermal.fluid,
        s = a.physical.stimulus
      for (const [name, ids] of Object.entries(populations)) for (const i of ids) count[name] += n.spikes[i]
      if (d.pure > 0) record.firstWater ??= k
      food = d.swallowed - d.pure
      if (food > 1e-7) record.firstFood ??= k
      hash.update(a.physical.pose)
      if (k % 10 === 0) {
        const force = w.rig.solver.d.actuator_force
        const leg = (side) =>
          engine.G.legs.reduce(
            (v, id, i) => v + (Math.floor(i / 7) % 2 === side ? Math.abs(force[id]) : 0),
            0,
          )
        record.series.push(
          [
            k,
            s.left,
            s.right,
            b.dm5?.bias ?? 0,
            b.dm5Turn,
            b.steer,
            b.turnL,
            b.turnR,
            a.endocrine.isn[0],
            s.biT,
            b.mn,
            b.mouth.open,
            b.feeding.swallow,
            a.cord.mn,
            a.cord.energy,
            a.body.legWork,
            a.x,
            a.y,
            a.z,
            a.yaw,
            d.pure,
            food,
            leg(0),
            leg(1),
            force[engine.G.rostrum],
            force[engine.G.haustellum],
            ...engine.G.lab.map((i) => force[i]),
          ].map((v) => +v.toFixed(7)),
        )
      }
    }
    Object.assign(record, {
      digest: hash.digest('hex'),
      waterNL: a.thermal.fluid.pure,
      foodNL: food,
      motorImpulse: sum(b.legs.impulse.map(Math.abs)),
      maxLegSignal: Math.max(...record.series.map((x) => x[14])),
    })
    assert.ok(record.series.flat().every(Number.isFinite))
    assert.ok(record.maxLegSignal >= 0)
    if (variant === 'silencePN') assert.equal(count.DM5_lPN, 0)
    console.log(
      id,
      seed,
      sign,
      variant,
      record.firstWater,
      record.firstFood,
      record.waterNL,
      record.digest.slice(0, 10),
    )
    rows.push(record)
  } finally {
    w.rig.dispose()
  }
}
for (const [id, seed, sign] of [
  [20, 495, 1],
  [24, 58963, 1],
  [24, 58963, -1],
  [24, 18443, 1],
  [24, 18443, -1],
]) {
  const variants = [
    'intact',
    'cordOut',
    'local',
    'both',
    'afferentOnly',
    id === 24 ? 'silencePN' : 'isnBiT',
    'restored',
  ]
  const first = rows.length
  for (const variant of variants) trial(id, seed, variant, sign)
  await writeFile(
    file,
    JSON.stringify(
      {
        dt: 0.01,
        whole: true,
        frontAdapt: true,
        tdt: true,
        columns: [
          'k',
          'left',
          'right',
          'dm5Bias',
          'dm5Turn',
          'steer',
          'turnL',
          'turnR',
          'isn',
          'biT',
          'mn9',
          'opening',
          'swallow',
          'cordMN9',
          'cordLegSignal',
          'legWork',
          'x',
          'y',
          'z',
          'yaw',
          'waterNL',
          'foodNL',
          'legAbsL',
          'legAbsR',
          'rostrumForce',
          'haustellumForce',
          'labLForce',
          'labRForce',
        ],
        rows,
      },
      null,
      2,
    ) + '\n',
  )
  assert.equal(rows.at(-1).digest, rows[first].digest)
  global.gc?.()
}
