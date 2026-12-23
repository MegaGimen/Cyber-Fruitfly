// Record all arriving sources outside the 20 shared cells. Their firing is
// read after the same integration window as the historical VA1v readout.
import db from './song_contacts.json' with { type: 'json' }
import ext from '../endocrine/extra.json' with { type: 'json' }
import { referenceHz } from './va_input.mjs'
import { mix } from '../endocrine/brain.mjs'
const { male: m } = ext
const ids = [...m.pheromone.dst, ...m.social[0].dst, ...m.social[1].dst]
if (
  !ids.every((j, i) => j === db.ids[i]) ||
  !m.pheromone.src.every((j, i) => db.sources[i][0] === j) ||
  new Set(ids).size !== 20
)
  throw Error('求偶支路编号错误')
const stages = [m.pheromone, ...m.social]
const book = Object.create(null)
for (const [j, [i]] of db.sources.entries()) {
  if (ids.includes(i) || book[i] !== undefined) throw Error('重复传入')
  book[i] = j
}
export function checkContacts(g) {
  for (const [i, b, sign, edges] of db.sources.map((q) => [q[0], q[1], q[2], q[4]])) {
    if (g.ids[i] !== b || g.sign[i] !== sign) throw Error('节点符号错误')
    const entries = []
    const local = g.arbors?.[i],
      links = local ?? g.links
    for (let k = local ? 0 : g.ptr[i]; k < (local ? links.length : g.ptr[i + 1]); k++) {
      const dst = ids.indexOf(links[k] & 262143)
      if (dst >= 0) entries.push([dst, links[k] >>> 18])
    }
    const key = ([d]) => d
    const norm = (z) => JSON.stringify(z.slice().sort((a, b) => key(a) - key(b)))
    if (norm(edges) !== norm(entries)) throw Error('投射权重不匹配 ' + i)
  }
}
export function collect(n) {
  const batch = []
  if (n)
    for (let j = 0; j < n.nEmitted; j++) {
      const i = n.emitted[j],
        k = book[i]
      if (k !== undefined) batch.push(k, n.spikes[i])
    }
  return batch
}
export const sourceTypes = db.sources.map((q) => q[3])
export const sourceIDs = db.sources.map((q) => q[1])
const rec = new Set([
  'VA1v_adPN',
  'VA1v_vPN',
  'DA1_lPN',
  'DL3_lPN',
  'LH007m',
  'LH008m',
  'LH002m',
  'LHAV1a1',
  'AL-AST1',
  'VA1d_adPN',
])
const p = (x) => Math.max(x, 0)
export class Axons {
  constructor(base = referenceHz) {
    this.rates = new Float64Array(db.sources.length)
    this.seen = new Uint8Array(db.sources.length)
    this.list = []
    this.spikes = new Uint16Array(db.sources.length)
    this.base = base
  }
  step(batch, dt = 0.01) {
    for (let j = 0; j < batch.length; j += 2) {
      const k = batch[j]
      this.spikes[k] = batch[j + 1]
      if (!this.seen[k]) {
        this.seen[k] = 1
        this.list.push(k)
      }
    }
    const r = this.rates
    for (const k of this.list) {
      r[k] = mix(r[k], this.spikes[k] / (dt * this.base), 0.055, dt)
      this.spikes[k] = 0
    }
  }
}
const stage = (i) => (i < 11 ? 0 : i < 18 ? 1 : 2)
export class SharedInput {
  constructor() {
    this.receptor = new Float64Array(20)
    this.excitatory = new Float64Array(3)
    this.inhibitory = new Float64Array(3)
    this.activity = new Float64Array(20)
    this.chem = 0
    this.output = 0
  }
  read(axons, cut = {}) {
    const { activity: z, receptor: a, excitatory: e, inhibitory: n } = this
    a.fill(0)
    e.fill(0)
    n.fill(0)
    const { list, rates } = axons
    // The original eight afferents are included exactly once, in their
    // original multiplication order. No identities of other flies enter.
    for (let i = 0; i < 8; i++)
      if (!cut.VA1v_adPN) {
        const x = rates[i]
        for (const [j, c] of db.sources[i][4]) {
          if (j >= 11) throw Error('新增的 VA1v 旁路需要单独核查')
          const u = x * c
          e[stage(j)] += u
          a[j] += u
        }
      }
    if (!cut.base)
      for (const i of list) {
        if (i < 8) continue
        const [, , sign, t, edges] = db.sources[i]
        if (cut[t] || (cut.olfOnly && !rec.has(t)) || (cut.only && !cut.only.includes(t))) continue
        const u = sign * rates[i]
        if (!u) continue
        for (const [j, c] of edges) {
          const k = stage(j)
          if (cut.noStage === k || (cut.oneStage !== undefined && k !== cut.oneStage)) continue
          if (cut.noPair && cut.noPair[0] === t && cut.noPair[1] === k) continue
          const v = u * c
          a[j] += v
          if (v > 0) e[k] += v
          else n[k] += v
        }
      }
    for (let k = 0; k < 3; k++) {
      const shift = [0, 11, 18][k],
        pre = [0, 0, 11][k],
        scale = [5, 38, 466][k]
      const q = stages[k]
      for (let j = 0; j < q.w.length; j++) {
        let w = a[shift + j]
        if (k > 0) for (let i = 0; i < q.w[j].length; i++) w += q.w[j][i] * z[pre + i]
        const f = 1.75 * Math.tanh((0.65 * w) / scale)
        z[shift + j] = cut.linear ? f : p(f)
      }
    }
    let total = 0
    for (let i = 0; i < 11; i++) total += z[i]
    this.chem = (total * 2.75) / 11
    this.output = (z[18] + z[19]) * 0.5
    return this
  }
}
