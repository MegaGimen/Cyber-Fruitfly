import { CalorimetryRoom } from '../exchange/room.mjs'
import { wirePads, onLiquid } from './pads.mjs'
import { SweetAfferents } from './receptor.mjs'
import { effectors, types } from './domain.mjs'
import { WaterTaste } from '../motor/water.mjs'
import { clip, types as motor, side } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
const { tanh, max } = Math
for (let i = 0; i < effectors.length; i++)
  if (types[effectors[i]] !== motor.proboscis[i]) throw Error('口器运动神经顺序不一致')
// Sugar and pure water are separate afferents. The historical water branch
// is retained as an internal control, including the unresolved tarsal input.
class TasteUnit {
  constructor(a, w, settings) {
    this.world = w
    this.fly = a
    this.primary = new (settings.receptors ?? SweetAfferents)(settings)
    this.legs = new Float64Array(10)
    this.lips = [0, 0]
    this.waterTone = 0
    this.commands = { base: 0, distal: 0, left: 0, right: 0 }
    this.observation = !!settings.recordOnly
  }
  sample(s, cut) {
    const a = this.fly,
      w = this.world
    this.legs.fill(0)
    this.lips.fill(0)
    const cue = a.jaw.last
    const solute = (f) => (f && f.amount > 0 && f.sweetness > 0 && !f.pure ? f.sucroseMM : 0)
    if (cue && cue.at === w.ms - 10) for (let j = 0; j < 2; j++) this.lips[j] = solute(w.food[cue.hit[j]])
    const pads = a.pads
    if (pads.last?.at === w.ms - 10 && pads.last.depth[0] != null) {
      for (const q of [pads.body.proximal, pads.body.pads])
        for (const part of q) {
          if (part.leg > 1) continue
          const idx = part.leg * 5 + part.segment - 1
          for (const food of w.food)
            if (solute(food) > 0 && onLiquid(part, food)) this.legs[idx] = max(this.legs[idx], solute(food))
        }
    }
    this.primary.sample(this.legs, this.lips, a.h.insulin, cut, s.waterLips)
    const u = this.commands,
      m = this.primary.muscle
    u.base = u.distal = u.left = u.right = 0
    for (let i = 0; i < effectors.length; i++) {
      const t = types[effectors[i]]
      if (t === 'MN9') u.base += m[i]
      else if (t === 'MN4a' || t === 'MN4b') u.distal += m[i]
      else if (side.proboscis[i]) u.right += m[i]
      else u.left += m[i]
    }
  }
  act(s, stretch, cut) {
    const b = this.fly.brain,
      m = b.mouth
    b.water ??= new WaterTaste()
    const d = s.thirst * s.biT,
      accept = (d * d) / (d * d + 0.24 ** 2)
    const spikingWater = this.primary.drivesWater
    const water = spikingWater ? 0 : b.water.sample(s, cut) * accept * (1 - stretch) * (1 - b.alarm)
    this.waterTone = mix(this.waterTone, cut.MN9 ? 0 : clip(water), 0.035)
    // Preserve the water system on its own current. Neither s.tarsal nor
    // the old merged sweet signal may start the sugar motion in this arm.
    m.update(0, this.waterTone, cut, s.oral, spikingWater ? null : b.water.input)
    const u = this.commands
    b.rawMN9 = clip(u.base)
    b.mn = mix(b.mn, cut.MN9 ? 0 : clip(water + b.rawMN9), 0.035)
    m.pump = clip(m.pump + b.rawMN9)
    m.hinge = clip(m.hinge + b.rawMN9 * tanh(u.distal * 1.15))
    if (this.lobes) this.lobes.output(s.oral, m, cut)
    else {
      const factor = b.rawMN9 * (s.oral?.gate ?? 1)
      m.lab[0] = clip(m.lab[0] + factor * tanh(u.left * 0.76))
      m.lab[1] = clip(m.lab[1] + factor * tanh(u.right * 0.76))
    }
    m.open = clip(1.4 * max(0, m.hinge * (m.lab[0] + m.lab[1]) * 0.5))
    b.feeding.update(s, m.pump, cut)
  }
}
function attach(w, a, options) {
  wirePads(a, !!options.replaceFeet)
  const channel = new TasteUnit(a, w, options)
  a.palate = channel
  const base = a.brain.oral.bind(a.brain)
  a.brain.oral = (s, stretch, cut = {}) => {
    if (!channel.shared) channel.sample(s, cut)
    else if (channel.sampledAt !== w.ms) throw Error('口器收到过期的感觉信号')
    if (channel.observation) base(s, stretch, cut)
    else channel.act(s, stretch, cut)
  }
}
export class RelayRoom extends CalorimetryRoom {
  constructor(cfg, options = {}) {
    super(cfg, options.routine)
    this.sweetOptions = options
    for (const [j, f] of this.food.entries()) f.sucroseMM = f.pure ? 0 : (cfg.food[j].molarity ?? 0.7) * 1000
    for (const a of this.flies) attach(this, a, options)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.sweetOptions) attach(this, a, this.sweetOptions)
    return a
  }
}
