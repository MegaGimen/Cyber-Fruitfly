// One common preparation for all room configurations. Only the optional
// second argument of the offline constructor may specify interventions.
import { diskAt, checkDisk } from './disk.mjs'
import { Velocity, ChemicalRelay } from './velocity.mjs'
import { Community } from '../unified/world.mjs'
import { Motion, anatomy } from './motion.mjs'
import { Camera, checkRail, sceneAt } from './camera.mjs'
import { attachLaunch } from './launch.mjs'
import reference from './unit.json' with { type: 'json' }
import { id, types } from '../motor/connect.mjs'
const { min, max } = Math
const { map, leftTarget, source } = anatomy
const first = source.length - map.length
if (!map.every((n, i) => id.loom[n] === source[first + i] && types.loom[n] === 'LPLC2'))
  throw Error('LPLC2 顺序错误')
export function observe(a, settings = {}) {
  const camera = new Camera(),
    motion = new Motion({ gain: settings.gain, mode: settings.mode })
  const unit = settings.reference === 'raw' ? 1 : reference[settings.reference ?? 'peak']
  if (!(unit > 0)) throw Error('缺少电位换算依据')
  const state = (a.optics = {
    camera,
    motion,
    unit,
    ready: false,
    max: [0, 0],
    sum: [0, 0],
    peak: 0,
  })
  if (settings.velocity) {
    state.velocity = settings.afferent
      ? new settings.afferent(motion, settings)
      : new Velocity(settings.speedReference)
    state.relay = new ChemicalRelay()
    a.brain.wings.retinalRelay = (input, dest, cut) => state.relay.add(input, dest, cut)
  }
  if (!settings.oldReceptors) a.rival.retinalLight = camera.photo
  if (!settings.oldExpansion)
    a.brain.wings.retinalInput = (out, cut) => {
      state.velocity?.project(out)
      for (let i = 0; i < map.length; i++)
        out[map[i]] = cut.blind || cut.LPLC2 ? 0 : min(1, motion.out[i] / unit)
    }
  if (!settings.oldLaunch) state.launch = attachLaunch(a, settings)
  return state
}
export class OpticRoom extends Community {
  constructor(cfg, settings = {}) {
    super(cfg)
    this.rails = structuredClone(cfg.rails ?? [])
    for (const r of this.rails) checkRail(r, this.limits)
    this.disks = structuredClone(cfg.disks ?? [])
    for (const d of this.disks) checkDisk(d, this.limits)
    this.opticSettings = settings
    for (const a of this.flies) observe(a, settings)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.opticSettings) observe(a, this.opticSettings)
    return a
  }
  objects(time = this.t) {
    return sceneAt(this.rails, time)
  }
  discs(time = this.t) {
    return this.disks.map((d) => diskAt(d, time))
  }
  expose() {
    const t = (this.ms - 10) / 1000
    const cameras = []
    for (const a of this.flies)
      if (a.alive) {
        const { camera } = a.optics
        camera.pose(a, t, this.flies.length > 1)
        a.mech.stance?.capture(camera.rig, a)
        cameras.push(camera)
      }
    const stimuli = this.objects(t),
      disks = this.discs(t)
    for (const a of this.flies)
      if (a.alive) {
        const state = a.optics
        const { camera, motion, unit } = state
        const image = camera.capture(this, cameras, stimuli, this.cut.blind, disks)
        if (!state.ready) {
          motion.prime(image)
          state.velocity?.prime(image)
          state.ready = true
        }
        motion.step(image, this.cut)
        state.velocity?.step(image, this.cut)
        state.max.fill(0)
        state.sum.fill(0)
        state.peak = 0
        for (let j = 0; j < map.length; j++) {
          const side = leftTarget[j] ? 0 : 1
          const response = min(1, motion.out[j] / unit)
          if (response > state.max[side]) state.max[side] = response
          state.sum[side] += response
          if (motion.out[j] > motion.out[state.peak]) state.peak = j
        }
      }
  }
}

export class CompoundRoom extends OpticRoom {
  constructor(cfg, settings = {}) {
    super(cfg, { ...settings, velocity: true })
  }
}
