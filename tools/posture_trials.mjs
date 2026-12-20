// Independent articulated failures. Initial conditions and the imposed
// brief loss of grip do not alter any root coordinate after release.
import { loadRuntime, createPhysical } from '../observe/world/node.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const { sin, cos, PI, hypot, max, min } = Math
const rt = await loadRuntime(false)
const rows = [],
  dev = process.argv.includes('--dev')
const extend = process.argv.includes('--long')
const challenge = process.argv.includes('--new')
assert.ok(!(dev && extend) && !(dev && challenge))
const seeds = dev
  ? [329]
  : challenge
    ? [8839, 69811, 77353, 83947, 92581, 90139]
    : [46127, 54689, 72195, 82639, 96311, 114137]
const original =
  extend && !challenge
    ? JSON.parse(await readFile(new URL('../results/life/posture.json', import.meta.url)))
    : null
const config = challenge ? { fluctuation: true, localVapour: true } : {}
const suffix = (dev ? '-pilot' : '') + (extend ? '-long' : '') + (challenge ? '-new' : '')
const path = new URL('../results/life/posture' + suffix + '.json', import.meta.url)
if (process.argv.includes('--resume')) {
  const prior = JSON.parse(await readFile(path))
  assert.deepEqual(prior.seeds, seeds)
  assert.deepEqual(prior.config, config)
  rows.push(...prior.rows)
}
const tilt = dev ? [172] : [103, 127, 152, 183, 211, 254]
function run(seed, j, scene) {
  const side = j % 2 ? 1 : -1
  const pocket = scene === 'corner'
  const roll = scene === 'roll' ? tilt[j] : 0
  const steps = pocket ? (dev ? 480 : extend ? 3000 : 900) : 530
  const w = createPhysical(rt, pocket ? 6 : 4, seed, {
    initialWater: 0.92,
    initialEnergy: 0.49,
    ...config,
    tdt: true,
    frontAdapt: true,
    startRoll: roll,
    measuredBristles: true,
    customize(w) {
      if (!pocket) return
      w.food = []
      w.boxes = [
        { left: -9, right: 9, top: 6, bottom: 4, height: 39.95 },
        { left: -9, right: 9, top: -4, bottom: -6, height: 39.95 },
        { left: side > 0 ? 7 : -9, right: side > 0 ? 9 : -7, bottom: -4, top: 4, height: 39.95 },
      ]
      w.stats = w.boxes.map(() => ({ collisions: 0, front: 0, around: 0, over: 0 }))
      w.flies[0].x = side * 4.9
      w.flies[0].yaw = (side > 0 ? 0 : PI) + ((j % 3) - 1) * 0.25
    },
  })
  const a = w.flies[0],
    p = a.physical,
    s = w.rig.solver
  const r = {
    seed,
    side,
    scene,
    roll,
    steps,
    stable: null,
    standingFrames: 0,
    exit: null,
    unsupported: 0,
    inverted: 0,
    longest: 0,
    contact: 0,
    still: 0,
    firstFlight: null,
    retreat: 0,
    along: 0,
    profile: [],
  }
  const gains = rt.G.adh.map((i) => s.m.actuator_gainprm[10 * i])
  let stable = 0,
    upside = 0,
    x = a.x,
    y = a.y,
    active = 0
  try {
    for (let k = 1; k <= steps; k++) {
      if (scene === 'slip') {
        const slick = k >= 15 && k < 35
        for (const [i, id] of rt.G.adh.entries()) s.m.actuator_gainprm[10 * id] = slick ? 0 : gains[i]
        s.opt.gravity.set(
          slick ? [-144 * side, 75, Math.sqrt(981 ** 2 - 144 ** 2 - 75 ** 2) * -1] : [0, 0, -981],
        )
      }
      w.step()
      const q = p.senses,
        support = p.support && p.pads.some((v) => v > 0.15)
      const upright = p.up > 0.75 && support
      const bump = p.rim > 0 || w.stats?.some((o) => o.touch)
      if (!support) r.unsupported++
      if (p.up < 0) {
        r.inverted++
        upside++
      } else upside = 0
      r.longest = max(r.longest, upside)
      if (a.speed < 0.3 && a.body.stroke < 0.15) r.still++
      if (upright) r.standingFrames++
      if (upright && (scene !== 'slip' || k >= 35)) stable++
      else stable = 0
      if (stable >= 8) r.stable ??= k - 7
      if (r.stable && p.airborne) r.firstFlight ??= k
      if (pocket && a.x * side < -9.86 && Math.abs(a.y) < 4 && p.up > 0.65) r.exit ??= k
      if ((a.x - x) * cos(a.yaw) + (a.y - y) * sin(a.yaw) < -0.005 && support) r.retreat++
      if (bump) {
        r.contact++
        r.along += hypot(a.x - x, a.y - y)
      }
      x = a.x
      y = a.y
      if (k % 5 === 0)
        r.profile.push(
          [
            k,
            x,
            y,
            p.thZ,
            p.up,
            +!!support,
            +!!bump,
            a.speed,
            a.body.stroke,
            p.flights.total,
            a.brain.wings.tactile,
          ].map((x) => +x.toFixed(5)),
        )
    }
    if (original) {
      const first = original.rows.find((x) => x.scene === scene && x.seed === seed)
      assert.deepEqual(r.profile.slice(0, 180), first.profile)
    }
    r.bouts = p.flights.total
    r.end = p.up
    console.log(
      seed,
      scene,
      roll,
      r.stable,
      r.firstFlight,
      r.exit,
      r.inverted,
      r.longest,
      r.retreat,
      r.contact,
      Math.round(r.along),
      r.end.toFixed(2),
    )
    rows.push(r)
  } finally {
    w.rig.dispose()
  }
}
for (const [j, seed] of seeds.entries()) {
  if (rows.some((r) => r.seed === seed)) continue
  for (const scene of extend ? ['corner'] : ['roll', 'slip', 'corner']) run(seed, j, scene)
  await writeFile(path, JSON.stringify({ seeds, tilt, config, rows }) + '\n')
}
