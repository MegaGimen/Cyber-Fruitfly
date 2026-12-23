// A single preparation for all releases, including subsequently eclosed adults.
import { indices } from '../sap/domain.mjs'
import { DropRoom } from '../meniscus/room.mjs'
import { WaterTaste } from '../motor/water.mjs'
import { Approach } from '../motion/circuit.mjs'
import { Panorama } from '../motion/retina.mjs'
import { clip, mean } from '../motor/connect.mjs'
import { Observation as Base } from '../meniscus/record.mjs'
import { prepare } from './scenes.mjs'

function attach(w, a) {
  if (a.integration) throw Error('重复接入')
  const b = a.brain,
    l = b.legs,
    env = b.environment,
    p = a.palate
  const vision = new Approach({ edges: true, rapid: true, tripod: true, scale: 1, highpass: 0.75 })
  const view = new Panorama()
  const state = (a.integration = { vision, view, tick: -1, samples: 0, initialTaste: 0, spikeDrive: 0 })
  // Same graded tarsal extension and water relay as the survival preparation.
  // Keep the two estimates of MN9 activity bounded, never sum them.
  b.water = new WaterTaste()
  const sample = p.sample.bind(p)
  p.sample = (s, cut) => {
    sample(s, cut)
    state.initialTaste = b.rawMN9
    state.spikeDrive = cut.MN9 ? 0 : clip(p.commands.base)
    b.rawMN9 = Math.max(b.rawMN9, state.spikeDrive)
    state.samples++
  }
  // Preserve the existing once-per-step guard of the touch pathway.
  const touch = l.touchDrive.bind(l)
  l.touchDrive = (s, cut) => {
    if (state.tick === w.steps) return
    state.tick = w.steps
    if (vision.observation > 1e-12 && !cut.MDN) {
      l.touchActive = true
      const support = cut.tripodGain ? s.foot : clip(2 * s.foot)
      for (let j = 0; j < l.mdn.length; j++)
        l.mdn[j] = clip(l.mdn[j] + (0.27 / 0.73) * vision.backward[j] * support)
    }
    touch(s, cut)
  }
  const premotor = env.premotor.bind(env)
  let baseBrake = env.brake
  env.premotor = (brain, s, cut) => {
    env.brake = baseBrake
    premotor(brain, s, cut)
    baseBrake = env.brake
    env.brake = clip(baseBrake + (1 - baseBrake) * vision.slowing * s.foot)
  }
}
export class IntegratedRoom extends DropRoom {
  constructor(cfg) {
    super(cfg, { recordOnly: true })
    for (const a of this.flies) attach(this, a)
    this.installed = true
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.installed) attach(this, a)
    return a
  }
  expose() {
    super.expose()
    // Render all retinas before integrating any body. Adapt the coordinate
    // origin to the thorax centre used in the existing habitat ray model.
    const flies = this.flies
      .filter((a) => a.alive)
      .map((a) => ({ x: a.x, y: a.y, yaw: a.yaw, physical: { thZ: a.z + 1.32 }, a }))
    const world = { flies, boxes: this.boxes, cut: this.light ? this.cut : this.dark }
    for (const v of flies) {
      const { view, vision } = v.a.integration
      view.render(world, v)
      vision.read(view, v.a.turn, 0.01, world.cut)
    }
  }
}
export class Observation extends Base {
  constructor(id) {
    super(id, IntegratedRoom, prepare)
    this.captureSignals()
  }
  captureSignals() {
    this.frame.flies.forEach((f, i) => {
      const a = this.w.flies[i],
        b = a.brain,
        s = a.integration,
        v = s.vision
      const graph = a.palate.primary.brain
      const dots = f.alive ? graph.raster() : new Uint32Array()
      let afferent = 0,
        efferent = 0,
        fired = 0
      for (let j = 0; j < dots.length; j++) {
        const code = dots[j],
          n = (code >>> 18) & 63
        fired += n
        if (code & (1 << 24)) afferent += n
        if (code & (1 << 25)) efferent += n
        dots[j] = (code & ~262143) | indices[code & 262143]
      }
      f.local = { dots, active: dots.length, fired, afferent, efferent }
      f.circuit = [
        mean(v.integrator),
        mean(v.slow),
        v.slowing,
        mean(v.approach),
        v.observation,
        mean(b.legs.mdn),
        b.turnL,
        b.turnR,
        b.advance,
        s.initialTaste,
        s.spikeDrive,
        b.mn,
        b.mouth.hinge,
        b.mouth.pump,
      ]
    })
  }
  next() {
    const last = this.end
    super.next()
    if (last !== this.end) this.captureSignals()
  }
}
