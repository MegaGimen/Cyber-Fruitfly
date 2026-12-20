// Browser and headless checks both use the MuJoCo body. Only the observer
// keeps frames. No recorded positions, actions or grades enter the world.
import { createPhysical } from '../world/arena.mjs'
import { prepareScreen } from '../world/screens.mjs'
import { attach } from '../../motion/physiology.mjs'
import { mean } from '../../motor/connect.mjs'
const { min, max, atan2 } = Math
import { settings, condition, horizon, substeps } from './config.mjs'
export { settings, condition, horizon, substeps } from './config.mjs'
function start(rt, spec) {
  const { seed, side, form, arm } = spec
  const w = createPhysical(rt, 6, seed, {
    initialWater: 0.94,
    initialEnergy: 0.32,
    tdt: true,
    frontAdapt: true,
    history: true,
    trace: true,
    env: { windX: -8, windY: -side * 2.7 },
    measuredBristles: true,
    customize(v) {
      prepareScreen(v, form, side, arm)
      if (form === 'empty') {
        v.boxes = []
        v.stats = []
      }
      if (form === 'moving')
        Object.assign(v.boxes[0].motion, { phase: spec.initial, frequency: spec.frequency })
      if (arm === 'LC16' || arm === 'LPLC1') v.cut[arm] = true
    },
  })
  if (arm !== 'prior') attach(w, settings)
  return w
}
function sample(w, k, last) {
  const a = w.flies[0],
    b = a.brain,
    p = a.physical,
    f = w.food[0],
    box = w.boxes[0],
    stat = w.stats[0],
    eye = b.environment.image
  const touch = !!stat?.touch,
    old = last?.body
  const brace = !!p.support,
    contact = !!p.mouth
  const step = { ...last?.events }
  if (touch) step.first ??= k
  if (box && !touch && a.x > box.right + 1.5 && p.up > 0.6) step.clear ??= k
  if (contact) step.lips ??= k
  if (a.intake > 0) step.sip ??= k
  const left = (b.legs.mdn[0] + b.legs.mdn[1]) * 0.5
  const right = (b.legs.mdn[2] + b.legs.mdn[3]) * 0.5
  const body = {
    touch,
    brace,
    contact,
    visits: (old?.visits ?? 0) + +(touch && !old?.touch),
    hits: (old?.hits ?? 0) + +touch,
    swallowed: a.thermal.fluid.swallowed,
    energy: a.e,
    water: a.thermal.water,
    insulin: a.h.insulin,
    akh: a.h.akh,
    tyramine: a.h.tyramine,
    hunger: b.hunger,
    proboscis: b.mouth.hinge,
    pump: b.mouth.pump,
    lplc: eye ? mean(eye.integrator) : null,
    slow: eye ? eye.slowing : null,
    lc16: eye ? mean(eye.approach) : null,
    mdnL: left,
    mdnR: right,
    rev: mean(b.legs.rev),
    speed: a.speed,
    lift: p.flights.total,
    bristle: max(p.stimulus?.bristleL ?? 0, p.stimulus?.bristleR ?? 0),
    up: p.up,
    torso: p.thZ,
    x: a.x,
    y: a.y,
    yaw: a.yaw,
    wingL: a.body.left ?? 0,
    wingR: a.body.right ?? 0,
    alive: a.alive,
  }
  if (!Object.values(body).every((x) => typeof x !== 'number' || Number.isFinite(x)))
    throw Error('读数非有限')
  if (step.sip != null && (step.lips == null || step.sip < step.lips)) throw Error('摄入之前缺少唇瓣接触')
  if (box?.motion && k) {
    const solver = w.rig.solver
    const cy = solver.d.geom_xpos[(solver.fixed + 1) * 3 + 1] * 10
    if (Math.abs(cy - (box.top + box.bottom) * 0.5) > 1e-6) throw Error('视觉和物理墙位置不一致')
  }
  return {
    events: step,
    body,
    boxes: box
      ? [{ left: box.left, right: box.right, top: box.top, bottom: box.bottom, height: box.height }]
      : [],
    food: [{ x: f.x, y: f.y, r: f.r, initial: f.initial, stock: f.amount, pure: false }],
    poses: k ? p.micro : Float32Array.from(p.pose),
  }
}
export class ScreenRecord {
  constructor(rt, input) {
    this.spec = condition(input)
    this.w = start(rt, this.spec)
    this.nq = rt.G.nq
    this.frames = [sample(this.w, 0)]
    if (this.frames[0].poses.length !== this.nq) throw Error('初始姿态维数错误')
    this.cursor = this.latest = 0
    this.poseBytes = this.frames[0].poses.byteLength
  }
  dispose() {
    this.w?.rig.dispose()
    this.w = null
    this.frames.length = 0
  }
  seek(q) {
    if (!Number.isFinite(q)) throw RangeError('时间位置无效')
    this.cursor = min(this.latest, max(0, Math.round(q)))
  }
  step(units) {
    if (!Number.isInteger(units) || Math.abs(units) > substeps) throw RangeError('单步不在范围内')
    const requested = min(horizon, max(0, this.cursor + units))
    if (requested > this.latest) {
      const k = this.frames.length
      this.w.step()
      const row = sample(this.w, k, this.frames[k - 1])
      if (!row.poses || row.poses.length !== this.nq * substeps) throw Error('关节记录长度错误')
      this.poseBytes += row.poses.byteLength
      this.frames.push(row)
      this.latest = k * substeps
    }
    this.seek(requested)
  }
  read() {
    const fine = this.cursor % substeps
    const k = Math.floor(this.cursor / substeps),
      i = fine ? k + 1 : k
    const state = this.frames[k],
      motion = this.frames[i],
      a = state.body
    const slot = i === 0 ? 0 : (fine || substeps) - 1
    const pose = motion.poses.slice(slot * this.nq, (slot + 1) * this.nq)
    const [x, y, z, w, I, J, K] = pose
    const yaw = atan2(2 * (I * J + w * K), 1 - 2 * (J * J + K * K))
    return {
      position: this.cursor,
      end: this.latest,
      done: this.cursor === horizon,
      duration: horizon,
      spec: this.spec,
      book: this.frames.at(-1).events,
      neuralTime: k * 0.01,
      events: state.events,
      body: a,
      poseBytes: this.poseBytes,
      frame: {
        ms: this.cursor * 0.5,
        light: 1,
        food: state.food,
        boxes: motion.boxes,
        flies: [
          {
            pose: {
              x: 10 * x,
              y: 10 * y,
              z: 10 * z - 1.32,
              yaw,
              wingL: a.wingL,
              wingR: a.wingR,
              alive: a.alive,
              qpos: pose,
            },
          },
        ],
      },
    }
  }
}
