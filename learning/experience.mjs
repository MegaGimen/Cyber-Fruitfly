// Natural reinforcement for free movement. Only the environmental constructor
// interprets odor names. The synaptic model sees receptor rates and gut input.
import { Memory, receptor, encode } from './memory.mjs'
import { clip } from '../motor/connect.mjs'
export const odors = ['isopentyl acetate', '1-hexanol']
const mean = (x) => x.reduce((s, v) => s + v, 0) / x.length
export class Experience {
  constructor(previous) {
    this.mb = new Memory()
    if (previous) this.mb.g.forEach((r, i) => r.set(previous.mb.g[i]))
    this.elapsed = 0.05
    this.lateral = 0
    this.value = 0
    const stats = this.mb.changes()
    this.loss = mean(stats.map((r) => r.loss))
    this.changed = stats.reduce((a, x) => a + x.n, 0)
    this.kc = null
    this.left = null
    this.right = null
  }
  sample(s, h, cut, dt) {
    // Fast bilateral sensory sampling; refresh the sparse KC pattern at 20 Hz.
    // The trace and release integrators still run on 10 ms ticks.
    this.elapsed += dt
    if (this.elapsed >= 0.05 - 1e-10) {
      this.elapsed = 0
      const l = s.odorL,
        r = s.odorR
      const gain = cut.smell ? 0 : 1
      this.left = encode(l.map((x) => gain * x))
      this.right = encode(r.map((x) => gain * x))
      this.kc = encode(l.map((x, i) => gain * 0.5 * (x + r[i])))
    }
    const reward = clip(s.ingestedSugar)
    const m = this.mb
    // Only appetitive reinforcement here. Leave opponent prediction feedback
    // to the separate conditioning intervention.
    m.tick(this.kc, reward, 0, dt, { ...cut, feedback: true })
    this.value = m.read(this.kc, cut).value
    const d = m.read(this.left, cut).value - m.read(this.right, cut).value
    this.lateral += (1 - Math.exp(-dt / 0.065)) * (d - this.lateral)
    const stats = m.changes()
    this.loss = mean(stats.map((r) => r.loss))
    this.changed = stats.reduce((a, x) => a + x.n, 0)
    return cut.smell || cut.read ? 0 : Math.tanh(29 * this.lateral)
  }
}
export function exposeFood(world, coordinates, chemicals = odors, prior) {
  const a = world.flies[0]
  a.brain.memory = new Experience(prior)
  a.odorL = new Float64Array(37)
  a.odorR = new Float64Array(37)
  coordinates.forEach(([x, y], i) => {
    world.addFood(x, y)
    const f = world.food.at(-1)
    f.profile = receptor(chemicals[i])
    f.emission = 3.2
  })
  return a.brain.memory
}
