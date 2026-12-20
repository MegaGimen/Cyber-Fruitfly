// Shared physical patches in a single world. The sensory and mechanical
// systems run before a single finite source is debited by each mouth.
import { Habitat, target } from './world.mjs'
import { integrate } from './facility.mjs'
import { hydration, mealNL } from '../endocrine/hydration.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { PI, hypot, min, max, abs } = Math
const physical = process.argv.includes('--physical'),
  dev = process.argv.includes('--dev')
const lib = physical ? await import('../observe/world/node.mjs') : null
const rt = physical ? await lib.loadRuntime(false) : null
const seeds = dev ? [341] : physical ? [72109, 54220] : [76523, 62511, 96404, 87151, 6073, 14112]
export function competition(seed, form, side = 1) {
  const off = 0.26 * Math.sin(seed)
  const q = side * 7
  const hungry = { energy: 0.32, water: 0.94 },
    dry = { energy: 0.85, water: 0.64 }
  const food = [
    target(0, -q, { r: 3.6, acv: 1, units: 0.1, molarity: 0.7 }),
    target(0, q, { water: true, r: 3.6, units: 0.1 }),
  ]
  const obstacle = { left: -2, right: 2, bottom: -1.9, top: 1.9, height: 10 }
  let flies = []
  if (['thirst', 'hunger', 'both'].includes(form)) {
    for (const ask of form === 'both' ? ['thirst', 'hunger'] : [form]) {
      const wet = ask === 'thirst'
      const y = (wet ? q : -q) + off
      for (const sign of [-side, side])
        flies.push({ x: sign * 3.3, y: y + 0.35 * sign, yaw: sign === 1 ? PI : 0, ...(wet ? dry : hungry) })
    }
  } else {
    // Approach different resources on the far side of a narrow passage.
    Object.assign(food[0], { x: 10, y: 0, r: 4.6, amount: 1, initial: 1 })
    Object.assign(food[1], { x: -10, y: 0, r: 4.6, amount: 1, initial: 1 })
    Object.assign(obstacle, { bottom: side > 0 ? 1.4 : -8, top: side > 0 ? 8 : -1.4 })
    flies = [
      { x: -4, y: off, yaw: 0, ...hungry },
      { x: 4, y: -off, yaw: PI, ...dry },
    ]
  }
  return integrate({ seed, food, boxes: [obstacle], flies, env: { temperature: 25, humidity: 55 } })
}
function chamber(cfg) {
  if (!physical) return new Habitat(cfg)
  const w = lib.createPhysical(rt, 6, cfg.seed, {
    tdt: true,
    frontAdapt: true,
    measuredBristles: true,
    history: true,
    vinegar: true,
    initialWater: 0.94,
    initialEnergy: cfg.flies[0].energy,
    env: cfg.env,
    customize(w) {
      w.food = structuredClone(cfg.food)
      w.boxes = structuredClone(cfg.boxes)
      w.flies = []
      w.serial = 0
      for (const f of cfg.flies) w.addFly(f.x, f.y, 'M', f.yaw, f.energy)
    },
  })
  w.flies.forEach((a, j) => hydration(a.thermal, cfg.flies[j].water))
  return w
}
function assess(seed, form, side, solo) {
  const cfg = competition(seed, form, side)
  if (solo) cfg.flies.length = 1
  const w = chamber(cfg),
    flies = w.flies
  const dur = physical ? (dev ? 3.4 : 5.4) : 12
  const r = {
    seed,
    form,
    side,
    solo,
    dur,
    cfg,
    peak: 0,
    head: 0,
    body: 0,
    separation: 1e5,
    paired: 0,
    released: false,
    touched: null,
    lastTouch: null,
    maxError: 0,
    ledger: [],
    agents: flies.map((a) => ({
      id: a.id,
      lip: 0,
      drank: 0,
      food: 0,
      dist: 0,
      air: 0,
      wall: 0,
      escaped: false,
    })),
    trace: [],
  }
  if (physical)
    w.rig.solver.observePair = (i, j, first, second, depth) => {
      r.peak = max(r.peak, -depth)
      if (first <= 3 && second <= 3) r.body = max(r.body, -depth)
    }
  let k = 0,
    last = flies.map((a) => [a.x, a.y, a.z]),
    lastContact
  try {
    while (w.t < dur - 1e-8) {
      const d = physical ? 0.01 : w.stepUntil(Math.round(dur * 1000)) * 0.001
      if (physical) w.step()
      let old = w.food.map((f) => (f.initial - f.amount) * mealNL)
      let contact = false
      for (const [i, a] of flies.entries()) {
        const b = r.agents[i],
          p = a.physical
        const f = a.thermal.fluid,
          q = a.digest
        const s = physical ? p.stimulus : a.stimulus
        const lip = s.lipTouch[0] + s.lipTouch[1] > 0
        b.lip += d * +lip
        if (lip) b.firstLip ??= w.t
        if (a.intake > 0) b.firstSip ??= w.t
        b.drank = f.pure
        b.food = a.foodIntake * mealNL - b.drank
        b.gut = q.volume * mealNL
        old[0] -= b.food + b.gut - q.pureNL
        old[1] -= b.drank + q.pureNL
        b.dist += hypot(a.x - last[i][0], a.y - last[i][1], a.z - last[i][2])
        b.air += d * +(physical ? p.airborne : a.thorax.air.airborne)
        b.wall += d * +(physical ? (p.anterior?.[0] || p.anterior?.[1] || 0) > 0 : a.mech.strike > 0)
        last[i] = [a.x, a.y, a.z]
        contact ||= physical ? p.meet.size > 0 : a.mech.otherContact > 0
        for (let j = 0; j < i; j++) {
          const other = flies[j]
          r.separation = min(r.separation, hypot(a.x - other.x, a.y - other.y, a.z - other.z))
        }
      }
      if (contact) {
        r.touched ??= w.t
        r.lastTouch = w.t
        r.paired += d
        lastContact = last.map((x) => x.slice())
      } else if (r.lastTouch !== null && w.t - r.lastTouch > 0.08) {
        r.released = true
        for (let j = 0; j < flies.length; j++) {
          if (hypot(...last[j].map((v, i) => v - lastContact[j][i])) > 1) r.agents[j].escaped = true
        }
      }
      r.maxError = max(r.maxError, ...old.map(abs))
      assert.ok(r.maxError < 1e-6, 'overdraw ' + old)
      assert.ok(w.food.every((f) => f.amount >= 0))
      if (k++ % 10 === 0)
        r.trace.push(
          [
            w.t,
            ...w.food.map((f) => f.amount * mealNL),
            ...last.flat(),
            +contact,
            ...r.agents.flatMap((x) => [x.food, x.drank]),
          ].map((v) => +v.toFixed(5)),
        )
    }
    r.stock = w.food.map((f) => f.amount * mealNL)
    if (!physical) r.contact = w.interaction
    if (solo) r.separation = null
    for (const b of r.agents)
      if (b.firstSip !== undefined) assert.ok(b.firstLip > 0 && b.firstLip <= b.firstSip)
    console.log(
      seed,
      form,
      side,
      solo ? 'solo' : 'shared',
      ...r.agents.map((u) => [u.food.toFixed(1), u.drank.toFixed(1)].join('/')),
      r.maxError.toExponential(2),
      r.paired.toFixed(2),
      r.released,
      Number(r.separation).toFixed(2),
      r.peak.toFixed(4),
      r.body.toFixed(4),
    )
    return r
  } finally {
    w.rig?.dispose()
  }
}
const rows = []
for (const seed of seeds)
  for (const side of dev ? [1] : [1, -1]) {
    for (const form of ['thirst', 'hunger', 'both', 'cross']) {
      rows.push(assess(seed, form, side, false))
      if (!dev && ['thirst', 'hunger'].includes(form)) rows.push(assess(seed, form, side, true))
    }
    await writeFile(
      new URL(
        '../results/habitat/crowd' + (physical ? '-body' : '') + (dev ? '-dev' : '') + '.json',
        import.meta.url,
      ),
      JSON.stringify({ seeds, physical, rows }) + '\n',
    )
  }
