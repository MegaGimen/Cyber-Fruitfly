// A port maps the existing sensory and muscle indices into a single MaleCNS.
// No local synaptic propagation remains. A selected local projection cut is
// expanded against the corresponding full row, never reused as a row offset.
import { NerveCord } from '../observe/world/cns.mjs'
import { indices, type, sugar, view } from './domain.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
const mask = (1 << 18) - 1
const check = (ok, why) => {
  if (!ok) throw Error(why)
}
const row = (g, i) => g.arbors?.[i] ?? g.links.subarray(g.ptr[i], g.ptr[i + 1])
const pupilCount = body.eyes.reduce((s, x) => s + x.idx.length, 0)
export function validate(full) {
  const local = view()
  check(full.n >= 165122 && full.edges === 25563197 && full.contacts === 124025046, 'MaleCNS 总数不符')
  let contacts = 0,
    inside = 0
  const byIndex = new Map(Array.from(indices, (a, k) => [a, k]))
  for (let i = 0; i < indices.length; i++) {
    const k = indices[i]
    for (const field of ['ids', 'sign', 'fanIn', 'sensory', 'motor'])
      check(full[field][k] === local[field][i], field + ' 未对齐 ' + k)
    const observed = new Map()
    for (const v of row(full, k)) {
      const peer = byIndex.get(v & mask)
      if (peer === undefined) continue
      check(!observed.has(peer), '重复边')
      observed.set(peer, v >>> 18)
    }
    const links = row(local, i)
    check(observed.size === links.length, '局部边数不一致')
    for (const link of links) {
      check(observed.get(link & mask) === link >>> 18, '突触数不一致')
      ++inside
      contacts += link >>> 18
    }
  }
  check(inside === 23505 && contacts === 254671, '局部接触总数变化')
  return { cells: local.n, inside, contacts }
}
function graft(c, full) {
  const g = { ...full, sign: full.sign.slice(), terminalPolarity: full.terminalPolarity?.slice() ?? [] }
  for (let i = 0; i < indices.length; i++) {
    const from = indices[i]
    g.sign[from] = c.sign[i]
    const cut = c.terminalPolarity?.[i]
    if (!cut) continue
    const old = row(c, i),
      target = new Map()
    for (let j = 0; j < cut.length; j++) if (cut[j] !== 1) target.set(indices[old[j] & mask], old[j] >>> 18)
    const next = row(full, from)
    const values = g.terminalPolarity[from]?.slice() ?? new Int8Array(next.length).fill(1)
    for (let j = 0; j < next.length; j++) {
      const dest = next[j] & mask
      if (!target.has(dest)) continue
      check(target.get(dest) === next[j] >>> 18, '投射长度变化')
      values[j] = 0
      target.delete(dest)
    }
    check(!target.size, '断路没有全部执行')
    g.terminalPolarity[from] = values
  }
  return g
}
export class SensoryPort {
  constructor(primary, full, { load = false, dep = false, silence = [] } = {}) {
    const local = (this.graph = primary.brain.graph)
    this.cns = new NerveCord(graft(local, full), 0.275, load ? 2000 : Infinity, dep ? 0.15 : 0)
    this.spikes = new Uint16Array(local.n)
    this.emitted = new Uint32Array(local.n)
    this.silent = new Uint8Array(local.n)
    this.fired = this.nEmitted = 0
    this.receptors = new Set(primary.sensory)
    for (const label of silence) for (const i of type(label)) this.silent[i] = 1
    for (const i of this.receptors) check(full.sensory[indices[i]] && !full.motor[indices[i]], '受器身份错误')
    check(this.receptors.size === primary.sensory.length, '受器重复')
    primary.brain = this
  }
  inject(i, x) {
    check(this.receptors.has(i), '只可刺激已核实的味觉受器')
    this.cns.inject(indices[i], x)
  }
  advance(steps) {
    const c = this.cns
    for (const j of sugar) c.graph.sign[indices[j]] = this.graph.sign[j]
    for (let j = 0; j < indices.length; j++) if (this.silent[j]) c.silent[indices[j]] = 1
    this.fired = c.advance(steps)
    this.nEmitted = 0
    for (let j = 0; j < indices.length; j++) {
      const s = (this.spikes[j] = c.spikes[indices[j]])
      if (s) this.emitted[this.nEmitted++] = j
    }
    return this.fired
  }
}
// In the multisensory case the already existing rivalry input code submits
// retina, olfactory and contact currents before we advance this very same
// nerve cord with its physical lip and tarsal inputs. The later oral actuator
// only reads the completed 10-ms interval. No second advance, no replay.
export function bind(fly, full, options = {}) {
  const p = fly.palate,
    primary = p.primary
  check(primary.steps === 0 && !fly.rival.core, '必须从同一初态开始')
  const port = new SensoryPort(primary, full, options)
  if (options.shared) {
    check(fly.sex === 'M' && primary.opts.mode === 'current', '共享感觉需雄蝇及连续受器电流')
    const r = fly.rival
    r.core = port.cns
    r.photo = new Float32Array(pupilCount)
    p.shared = true
    r.sensoryStep = (n, s, cut, dt) => {
      check(n === port.cns && Math.round(dt * 10000) === 100, '时钟或神经个体不一致')
      const start = n.clock
      p.sample(s, cut)
      check(n.clock === start + 100, '同一个体只能前进一次')
      p.sampledAt = p.world.ms
    }
  }
  return port
}
