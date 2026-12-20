// Use a plane-fixed reference frame. Changing gravity is equivalent to
// tilting the substrate for the static intervals. The ramp omits inertial
// forces from turning a real rig. Body coordinates are never set after launch.
import { loadRuntime, createPhysical } from './node.mjs'
import { writeFile } from 'node:fs/promises'
const { max, min, abs, PI, cos, sin, hypot } = Math
const adapt = process.argv.includes('--braced')
const explore = adapt || process.argv.includes('--validation')
const dev = explore || process.argv.includes('--dev'),
  rt = await loadRuntime(false)
const sweep = process.argv.includes('--probe')
const phase = process.argv.includes('--phase')
const low = phase || process.argv.includes('--low')
const stance = low || process.argv.includes('--support')
const long = stance || process.argv.includes('--tension')
const test = long || process.argv.includes('--pad')
const grid = [
  {},
  { baseline: 0.72, duty: 0.72 },
  { duty: 0.6, baseline: 0.41 },
  { duty: 0.55, baseline: 0.55, support: 0.35 },
  { duty: 0.7, baseline: 0.6, phase: 0.6 },
  { duty: 0.7, baseline: 0.6, phase: -0.8 },
]
if (long) {
  grid.length = 0
  for (let anchor of [0.08, 0.2, 0.35])
    for (let sweep of [0.04, 0.2]) {
      grid.push({ anchor, sweep, span: 0.16, duty: 0.68, baseline: 0.82, support: 0.7, exclusive: true })
    }
}
if (stance) {
  grid.length = 0
  for (const tone of [0.06, 0.16, 0.29])
    for (const flex of [0.14, 0.38]) {
      grid.push({
        tone,
        flex,
        pair: 1,
        anchor: 0,
        sweep: 0.045,
        span: 0.06,
        duty: 0.63,
        baseline: 0.86,
        support: 0.9,
        exclusive: true,
      })
    }
}
if (low) {
  grid.length = 0
  for (const anchor of [-0.1, -0.23, -0.4, -0.52])
    for (const stand of [0.24, 0.54, 0.66]) {
      grid.push({
        anchor,
        stand,
        tone: 0.1,
        flex: 0.18,
        pair: 1,
        latch: 0.8,
        sweep: 0.07,
        span: 0.035,
        duty: 0.64,
        baseline: 0.84,
        support: 0.82,
      })
    }
}
if (phase) {
  grid.length = 0
  for (const phase of [0, 0.76, -0.76, 1.54, -1.54, Math.PI])
    for (const span of [0.13, 0.26])
      for (const sweep of [0.12, 0.31]) {
        grid.push({
          anchor: -0.28,
          stand: 0.38,
          tone: 0.115,
          flex: 0.17,
          pair: 1,
          latch: 0.78,
          sweep,
          span,
          duty: 0.56,
          baseline: 0.84,
          support: 0.5,
          phase,
          exclusive: true,
        })
      }
}
const active = {
  anchor: -0.28,
  stand: 0.38,
  tone: 0.115,
  flex: 0.17,
  pair: 1,
  latch: 0.78,
  sweep: 0.31,
  span: 0.26,
  duty: 0.56,
  baseline: 0.84,
  support: 0.5,
  phase: 0,
  exclusive: true,
}
if (adapt) {
  grid.length = 0
  for (const tendon of [-0.2, 0, 0.18])
    for (const flexGuard of [0, 0.18]) {
      grid.push({ ...active, retain: 1, tendon, flexGuard })
    }
}
const selected = { ...active, retain: 1, tendon: 0, flexGuard: 0.18 }
const prefix = adapt
  ? 'incline-braced'
  : explore
    ? 'incline-validation'
    : phase
      ? 'incline-phase'
      : low
        ? 'incline-low'
        : stance
          ? 'incline-support'
          : long
            ? 'incline-tension'
            : test
              ? 'incline-grip-dev'
              : sweep
                ? 'incline-pad'
                : dev
                  ? 'incline-pilot'
                  : 'incline'
const seeds = adapt
  ? [506, 3134, 28407]
  : explore
    ? [28407, 16921, 506, 3134]
    : dev
      ? [28407]
      : [58433, 33781, 46829, 76819]
const levels = adapt ? [90] : explore ? [90, 35] : low ? [90] : sweep || test ? [90, 35] : [0, 35, 90]
const rows = []
const frames = adapt ? 170 : test || sweep || (dev && !explore) ? 145 : 325
const trial = (seed, angle, arm) => {
  const w = createPhysical(rt, 4, seed, {
    tdt: true,
    frontAdapt: true,
    initialEnergy: 0.55,
    pulvilli: test || adapt ? grid[arm] : explore ? active : dev ? null : selected,
    customize(w) {
      if (arm !== 'free') w.cut.flight = true
      if (!test && !adapt) w.cut[arm] = true
    },
  })
  const a = w.flies[0],
    s = w.rig.solver,
    f = s.flies[0],
    G = rt.G
  const r = {
    seed,
    angle,
    arm,
    series: [],
    slip: 0,
    span: 0,
    load: 0,
    support: 0,
    up: 0,
    peel: 0,
    contact: 0,
    transfer: 0,
    detached: 0,
    negative: 0,
  }
  let prev = Array(6).fill(0),
    last
  let fx = 0,
    fz = 0
  r.netX = r.netZ = r.edge = r.detachment = r.freeMax = r.attached = 0
  let gap = 0
  s.supportProbe = (d, N) => {
    // Root translation, dyne to microNewton. Excludes gravity and air.
    const contact = d.qfrc_constraint,
      actuator = d.qfrc_actuator
    fx += (contact[0] + actuator[0]) / N
    fz += (contact[2] + actuator[2]) / N
  }
  if (sweep) {
    const [factor, preload, scale] = arm.split('/').map(Number)
    const link = a.hinge.link.bind(a.hinge)
    a.hinge.link = (agent, u, rig) => {
      link(agent, u, rig)
      const adjust = u.adjust
      u.adjust = (t, p, ...rest) => {
        adjust(t, p, ...rest)
        for (let j = 0; j < 6; j++) {
          s.m.actuator_gainprm[G.adh[j] * 10] = factor * 0.966
          p[j] = preload + (1 - preload) * p[j]
          for (let i = 0; i < 7; i++) {
            const k = 10 * G.legs[j * 7 + i],
              g = (i < 5 ? 0.8 : 0.4) * scale
            s.m.actuator_gainprm[k] = g
            s.m.actuator_biasprm[k + 1] = -g
          }
        }
      }
    }
  }
  try {
    for (let k = 1; k <= frames; k++) {
      const tilt = ((angle * PI) / 180) * max(0, min(1, (k - 10) / 25))
      s.opt.gravity.set([-981 * sin(tilt), 0, -981 * cos(tilt)])
      if (arm === 'smooth') for (const id of G.adh) s.m.actuator_gainprm[id * 10] = 0
      fx = fz = 0
      w.step()
      const p = a.physical,
        pads = p.senses.pads,
        sen = f.d.sensordata
      const active = G.feet.map((i) => +(sen[i] > 1e-7)),
        load = G.feet.map((i) => 10 * sen[i])
      const support = active.reduce((a, b) => a + b, 0)
      const pressure = load.reduce((a, b) => a + b, 0)
      if (k === 35) {
        r.start = a.x
        r.originY = a.y
        r.minUp = p.up
        r.high = a.x
        r.low = a.x
      }
      if (k > 35) {
        for (let j = 0; j < 6; j++) {
          if (active[j] && prev[j]) {
            r.slip += hypot(pads[j][0] - last[j][0], pads[j][1] - last[j][1])
            r.span += 0.01
          }
          r.peel += +(prev[j] && !active[j])
          r.contact += +(!prev[j] && active[j])
        }
        r.high = max(r.high, a.x)
        r.low = min(r.low, a.x)
        r.load += pressure / (frames - 35)
        r.support += support / (frames - 35)
        r.up += p.up / (frames - 35)
        r.minUp = min(r.minUp, p.up)
        r.netX += fx / (frames - 35)
        r.netZ += fz / (frames - 35)
        r.edge += +(p.rim > 0)
        gap = support === 0 && p.thZ > 1.9 ? gap + 0.01 : 0
        r.freeMax = max(r.freeMax, gap)
        if (support >= 3 && p.up > 0.65) r.attached++
        if (gap >= 0.05 && r.attached > 15 && p.flights.sustained) r.detachment++
        r.negative += +(a.body.vx < -0.5)
        r.transfer += +(support >= 2 && p.up > 0.65)
        r.detached += +(support === 0 && p.thZ > 1.9)
      }
      if (k % 5 === 0)
        r.series.push(
          [
            k,
            a.x,
            a.y,
            p.thZ,
            p.up,
            a.yaw,
            a.body.vx,
            support,
            pressure,
            a.body.stroke,
            ...load,
            fx,
            fz,
            a.attachment?.drive ?? 0,
          ].map((v) => +v.toFixed(5)),
        )
      prev = active
      last = pads
    }
    r.rise = a.x - r.start
    r.side = a.y - r.originY
    r.slipSpeed = r.slip / (r.span || 1)
    r.flights = a.physical.flights.total
    console.log(
      seed,
      angle,
      arm,
      ...[
        r.rise,
        r.high - r.start,
        r.side,
        r.up,
        r.support,
        r.load,
        r.slipSpeed,
        r.contact,
        r.peel,
        r.transfer,
        r.detached,
        r.flights,
        r.edge,
        r.netX,
        r.netZ,
      ].map((x) => +x.toFixed(3)),
    )
    rows.push(r)
  } finally {
    w.rig.dispose()
  }
}
for (const seed of seeds) {
  for (const level of levels)
    for (const arm of adapt
      ? grid.keys()
      : explore
        ? ['intact']
        : test
          ? grid.keys()
          : sweep
            ? ['2/0/1', '2/.3/1', '2/.65/1', '2/1/1', '2/.5/2', '2/.6/4']
            : dev
              ? ['intact', 'proprioception', 'smooth', 'free']
              : ['intact', 'proprioception', 'camp', 'smooth', 'free'])
      trial(seed, level, arm)
  await writeFile(
    new URL('../../results/life/' + prefix + '.json', import.meta.url),
    JSON.stringify({ seeds, levels, frames, grid, active, selected, rows }) + '\n',
  )
}
