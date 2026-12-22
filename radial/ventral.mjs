// Convergence onto the existing two TTMns. Source indices and order are
// checked against both copies of the projection data. No behavioural state.
import { id, side, types } from '../motor/connect.mjs'
import init from '../motor/initiation.json' with { type: 'json' }
import jump from '../motor/jump-map.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { CompoundRoom } from './room.mjs'
for (const name of ['long', 'jump', 'raise'])
  if (id[name].length !== init.groups[name].length || !id[name].every((k, i) => k === init.groups[name][i]))
    throw Error('LTct 神经编号不同')
if (
  id.jump.length !== 2 ||
  !id.jump.every((k, i) => k === jump.groups.jump[i] && side.jump[i] === jump.cells[k][2] - 1) ||
  new Set(side.jump).size !== 2
)
  throw Error('中足跳肌左右侧不同')
const { P } = projectors(init)
const channels = ['inhibit', 'lower', 'legIN']
const gain = { inhibit: 1 / 500, lower: 1 / 470, legIN: 1 / 90 }
for (const [j, k] of channels.entries()) {
  const row = init.edges['long>' + k]
  if (row.reduce((n, x, i) => n + (i % 3 === 2 ? x : 0), 0) !== [343, 695, 313][j])
    throw Error('LTct 化学连接数量不符')
}
export class Terminal {
  constructor({ oldLong = false, oldPool = false, oldOrder = false } = {}) {
    this.link = !oldLong
    this.shared = !oldPool
    this.physical = !oldOrder
    this.current = new Float64Array(2)
    this.source = new Float64Array(id.long.length)
    this.bySide = new Float64Array(2)
  }
  add(k, u, dest, cut) {
    if (!this.link || cut.longOutput || cut['long_' + k]) return
    this.source.set(u)
    if (cut.dnp11IN || cut.dnp02IN || cut.dnp06IN || cut.dnp04IN)
      for (let i = 0; i < this.source.length; i++)
        if (cut[types.long[i].toLowerCase() + 'IN']) this.source[i] = 0
    P['long>' + k](this.source, dest, gain[k])
  }
  // Slow synaptic current. The motor-cell threshold is applied once in
  // flight.afferents at the next neural tick, alongside GFC2 and the GF.
  integrate(input, cut) {
    for (let i = 0; i < 2; i++)
      this.current[i] =
        cut.TTMn || cut.legIN || cut.flight ? 0 : this.current[i] + 0.54 * (input[i] - this.current[i])
  }
  twitch(y) {
    if (!this.physical) return y
    for (let i = 0; i < 2; i++) this.bySide[side.jump[i]] = y[i]
    return this.bySide
  }
}
export class VentralRoom extends CompoundRoom {
  constructor(cfg, options = {}) {
    super(cfg, options)
    for (const a of this.flies) this.installTerminal(a)
  }
  installTerminal(a) {
    const b = a.brain
    if (b.wings.terminal || b.environment.flight.terminal) throw Error('重复接入 TTMn')
    b.wings.terminal = b.environment.flight.terminal = new Terminal(this.opticSettings)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.opticSettings) this.installTerminal(a)
    return a
  }
}
