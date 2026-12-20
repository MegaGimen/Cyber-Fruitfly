// Extras to the already registered screen_trials. Never changes its arms.
import { loadRuntime, createPhysical } from '../observe/world/node.mjs'
import { prepareScreen } from '../observe/world/screens.mjs'
import { attach, VisualLegs } from './physiology.mjs'
import { Approach } from './circuit.mjs'
import net from './contacts.json' with { type: 'json' }
import { mean } from '../motor/connect.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
const args = process.argv.slice(2),
  linked = args.includes('--linked'),
  ground = linked || args.includes('--ground'),
  clamps = ground || args.includes('--clamps')
const { atan2, sin, cos, abs, min, max, hypot } = Math
const patch = linked ? (await import('./mdn.mjs')).linkLegs : null
const rt = await loadRuntime(false)
const options = { edges: true, rapid: true, tripod: true, scale: 1, highpass: 0.75 }
const conditions = []
if (clamps)
  for (const seed of ground ? [13691, 46337, 29371, 72617] : [13691, 46337]) {
    conditions.push({ seed, side: 0, form: 'empty', arm: 'baseline' })
    for (const arm of ['LC16', 'MDN'])
      for (const side of [1, -1, 0]) conditions.push({ seed, side, form: 'empty', arm })
  }
else
  for (const seed of [95387, 61153, 24953])
    for (const side of [1, -1]) {
      conditions.push({ seed, side, form: 'empty', arm: 'absent' })
      for (const form of ['high', 'wide'])
        for (const arm of ['occluded', 'deafferent']) conditions.push({ seed, side, form, arm })
    }
const file = new URL(
  '../results/life/motion-' +
    (linked ? 'linked' : ground ? 'ground' : clamps ? 'unilateral' : 'controls') +
    '.json',
  import.meta.url,
)
const round = (x) => +x.toFixed(6)
const columns = 'k x y z yaw support rim rollUp touch bristle mdnL mdnR retreat swallowed'.split(' ')
const steps = clamps ? 250 : 640
const plan = {
  columns,
  options,
  conditions,
  steps,
  ...(ground ? { cut: { flight: true } } : {}),
  ...(linked ? { transfer: { gap: 1, rateScale: 35 } } : {}),
}
let rows = []
if (args.includes('--resume')) {
  const { rows: previous, ...last } = JSON.parse(await readFile(file))
  assert.deepEqual(last, plan)
  rows = previous
}
const sideCode = (key) => net.groups[key].map((i) => (net.cells[i][2] === 1 ? 1 : -1))
const sideMap = { approach: sideCode('approach'), backward: sideCode('backward') }
function trial(q) {
  const { seed, side, form, arm } = q
  const settings = {
    initialWater: 0.94,
    initialEnergy: 0.32,
    tdt: true,
    frontAdapt: true,
    history: true,
    env: { windX: clamps ? 0 : -8, windY: clamps ? 0 : -side * 2.7 },
    measuredBristles: true,
    customize(w) {
      if (clamps) {
        prepareScreen(w, 'low', 1, 'absent')
        if (ground) w.cut.flight = true
        for (const f of w.food) f.amount = 0
      } else prepareScreen(w, form, side, arm)
    },
  }
  const w = createPhysical(rt, 6, seed, settings)
  const a = w.flies[0],
    p = a.physical,
    b = a.brain,
    f = w.food[0]
  let image
  if (clamps) {
    image = new Approach(options)
    b.legs = Object.assign(new VisualLegs(), b.legs, { image })
    if (linked) patch(b, plan.transfer)
  } else {
    attach(w, options)
    image = b.legs.image
  }
  let oldX = a.x,
    oldY = a.y,
    oldYaw = a.yaw,
    prior = false
  const e = {
    ...q,
    contacts: 0,
    hitTime: 0,
    firstBump: null,
    turn: null,
    crossed: null,
    cleared: null,
    arrival: null,
    lips: null,
    sip: null,
    through: 0,
    over: 0,
    sideShift: 0,
    bristle: 0,
    rim: null,
    through120: null,
    through250: null,
    history: [],
  }
  let yaw = 0,
    along = 0,
    retreat = 0,
    support = 0,
    toward = 0
  try {
    for (let k = 1; k <= steps; k++) {
      if (clamps) {
        const on = k > 50 && k <= 250 && arm !== 'baseline'
        const pop = arm === 'LC16' ? 'approach' : 'backward'
        const v = image[pop]
        for (let j = 0; j < v.length; j++) v[j] = +(on && (side === 0 || sideMap[pop][j] === side))
        if (pop === 'approach') image.project(0.01, {})
        image.observation = mean(image.backward)
      }
      w.step()
      const { x, y } = a,
        z = p.thZ
      const l = b.legs
      const touch = !!w.stats[0]?.touch
      const bristle = max(p.stimulus.bristleL, p.stimulus.bristleR)
      if (p.rim) e.rim ??= k
      if (k > 50 && clamps) {
        const dx = x - oldX,
          dy = y - oldY
        yaw += atan2(sin(a.yaw - oldYaw), cos(a.yaw - oldYaw))
        const dist = cos(oldYaw) * dx + sin(oldYaw) * dy
        along += dist
        support += 0.01 * +!!p.support
        if (p.support && dist < -0.005) retreat += 0.01
        if (p.support && dist > 0.005) toward += 0.01
        if (k === 120 || k === 250)
          e['through' + k] = {
            yaw: round(yaw),
            along: round(along),
            support: round(support),
            retreat: round(retreat),
            toward: round(toward),
          }
      }
      if (touch) {
        if (!prior) e.contacts++
        e.firstBump ??= k
        e.hitTime += 0.01
      }
      if (!e.firstBump && x < -5.8) {
        e.sideShift = max(e.sideShift, side * y)
        if (side * y > 2) e.turn ??= k
      }
      const box = w.boxes[0]
      if (box && x >= box.left && x <= box.right) {
        if (y > box.bottom && y < box.top && z < box.height - 0.25) e.through++
        if (z > box.height) e.over++
      }
      if (oldX < -3 && x >= -3) e.crossed ??= k
      if (!touch && x > -1.5 && p.up > 0.6) e.cleared ??= k
      if (!clamps && hypot(x - f.x, y - f.y, a.z) < f.r) e.arrival ??= k
      if (p.mouth) e.lips ??= k
      if (a.intake > 0) e.sip ??= k
      e.bristle = max(e.bristle, bristle)
      if (k % 5 === 0)
        e.history.push(
          [
            k,
            x,
            y,
            z,
            a.yaw,
            +!!p.support,
            +!!p.rim,
            p.up,
            +touch,
            bristle,
            (l.mdn[0] + l.mdn[1]) / 2,
            (l.mdn[2] + l.mdn[3]) / 2,
            mean(l.rev),
            a.thermal.fluid.swallowed,
          ].map(round),
        )
      prior = touch
      oldX = x
      oldY = y
      oldYaw = a.yaw
    }
    e.intake = a.thermal.fluid.swallowed
    e.around = w.stats[0]?.around ?? 0
    assert.equal(e.through, 0)
    if (e.intake > 0) assert.ok(e.lips && e.lips <= e.sip)
    if (clamps) assert.equal(e.intake, 0)
    if (arm === 'absent') assert.equal(e.contacts, 0)
    if (arm === 'deafferent') assert.equal(e.bristle, 0)
    return e
  } finally {
    w.rig.dispose()
  }
}
for (let j = rows.length; j < conditions.length; j++) {
  const q = trial(conditions[j])
  rows.push(q)
  const temp = new URL(file + '.tmp')
  await writeFile(temp, JSON.stringify({ ...plan, rows }) + '\n')
  await rename(temp, file)
  console.log(
    j,
    q.seed,
    q.side,
    q.form,
    q.arm,
    q.contacts,
    round(q.hitTime),
    q.sip,
    q.through120?.yaw ?? '-',
    q.through250?.yaw ?? '-',
    q.rim,
  )
  global.gc?.()
}
