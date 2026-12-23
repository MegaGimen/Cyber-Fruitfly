import { BristleField, audit, groups } from './receiver.mjs'
import { effectors, types } from '../sap/domain.mjs'
import { side, clip } from '../motor/connect.mjs'
import reach from './angle.json' with { type: 'json' }
const tested = new WeakSet()
export function motion(muscle, cut = {}) {
  const extension = [0, 0],
    spread = [0, 0]
  for (let j = 0; j < effectors.length; j++) {
    const t = types[effectors[j]]
    const h = side.proboscis[j]
    if (cut[t]) continue
    if (t === 'MN6') extension[h] += muscle[j]
    if (t === 'MN7') spread[h] += muscle[j]
  }
  // Preserve the original two side actuators and their muscle time constant.
  // MN8 receives synapses but is not treated as a second abductor.
  return {
    bend: extension.map((x) => reach.rest + reach.change * clip(x)),
    lab: spread.map((v) => Math.tanh(0.76 * v)),
  }
}
export class Lobes {
  constructor(w, a, options) {
    this.w = w
    this.a = a
    this.dendrites = options.field ?? new BristleField(w.cfg.seed ?? 4119, options.bend ?? 'surface')
    this.state = motion(a.palate.primary.muscle)
    this.extra = new Float64Array(groups.fill.length)
    this.brain = a.palate.primary.brain.cns
    const g = this.brain.graph
    if (!tested.has(g)) {
      audit(g)
      tested.add(g)
    }
  }
  emit(cut) {
    const q = this.a.jaw.last
    if (q && q.at !== this.w.ms - 10) throw Error('机械受器来自其他时刻')
    this.dendrites.update(q?.pose, q?.hit ?? [-1, -1], this.w.food, cut.labellarTouch || cut.BM_Taste)
    this.dendrites.input(this.brain)
  }
  snapshot(cut) {
    const n = this.brain
    this.dendrites.count(n)
    this.state = motion(this.a.palate.primary.muscle, cut)
    for (let j = 0; j < this.extra.length; j++) {
      const x = cut.MN12 || cut.MN12D ? 0 : clip(n.spikes[groups.fill[j]])
      this.extra[j] += -Math.expm1(-0.01 / 0.02) * (x - this.extra[j])
    }
  }
  output(oral, m, cut) {
    if (oral.bristle.some(Boolean)) throw Error('刚毛驱动被重复计入')
    for (let j = 0; j < 2; j++) m.lab[j] = this.state.lab[j]
    // The pre-existing pump sees the actual abduction estimate and the
    // activation of MN12D plus the separate pharyngeal distension term.
    oral.gate = 0.5 * (m.lab[0] + m.lab[1])
    const add = this.extra.reduce((s, x) => s + x, 0) / this.extra.length
    oral.dilation = cut.MN12 ? 0 : clip(oral.dilation + add)
  }
}
export function linkLobes(w, a, options = {}) {
  const p = a.palate
  if (p.lobes || !p.primary.brain.cns || p.primary.steps) throw Error('需要同一张未启动的中枢连接图')
  if (!p.primary.drivesWater) throw Error('独立水味驱动尚未关闭')
  const b = (p.lobes = new Lobes(w, a, options))
  const sample = p.sample.bind(p)
  p.sample = (s, cut) => {
    b.emit(cut)
    sample(s, cut)
    b.snapshot(cut)
  }
  const orient = a.jaw.orient.bind(a.jaw)
  a.jaw.orient = (pose, animal) => {
    orient(pose, animal)
    pose.lipPitch = b.state.bend.slice()
  }
  const old = a.oral.input.bind(a.oral)
  a.oral.input = (s, cut) => old(s, { ...cut, labellarTouch: true })
  return b
}
