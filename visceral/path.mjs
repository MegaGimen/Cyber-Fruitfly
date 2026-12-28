// Postsynaptic contact fractions, never normalized by a behavioural endpoint.
// Only the original female pump graph can receive these female projections.
import anatomy from './female.json' with { type: 'json' }
import pump from '../endocrine/feeding.json' with { type: 'json' }
import { mealNL, pumpVolume } from '../endocrine/hydration.mjs'
const { max, min, tanh } = Math
const offsets = (a) => new Map(a.map((x, i) => [x, i]))
export function compile(d) {
  const { source, cells, groups } = d
  const { bridge, IN1, CEM, PhG3, PhG4 } = groups
  if (
    new Set([...source, ...bridge, ...IN1, ...CEM]).size !==
    source.length + bridge.length + IN1.length + CEM.length
  )
    throw Error('中继包含端点')
  const destination = [...IN1, ...CEM]
  const sensor = offsets(source),
    out = offsets(destination),
    relay = offsets(bridge)
  const fraction = (i, n) => {
    const count = cells[i][3]
    if (!(n > 0 && count >= n)) throw Error('输入负荷错误')
    return n / count
  }
  const terms = bridge.map((i) => ({ i, kind: cells[i][2], from: [], to: [] }))
  for (const [x, y, w] of d.input) terms[relay.get(y)].from.push([sensor.get(x), fraction(y, w)])
  for (const [x, y, w] of [...d.toIN1, ...d.toCEM]) terms[relay.get(x)].to.push([out.get(y), fraction(y, w)])
  const direct = d.direct.map(([x, y, w]) => [sensor.get(x), out.get(y), fraction(y, w)])
  if (
    !source.every((i) => cells[i][2] === 'acetylcholine') ||
    !terms.every((t) => t.from.length && t.to.length)
  )
    throw Error('输入类型或解剖投射不符')
  return {
    terms,
    direct,
    n: source.length,
    nout: destination.length,
    nIN: IN1.length,
    types: source.map((i) => (PhG3.includes(i) ? 3 : PhG4.includes(i) ? 4 : 0)),
  }
}
const plan = compile(anatomy)
for (const k of ['IN1', 'CEM'])
  if (!anatomy.groups[k].every((i, j) => pump.female[k.toLowerCase()][j] === anatomy.cells[i][0]))
    throw Error('接收者顺序不符')
export class Pharynx {
  constructor(glu, model = plan) {
    if (![-1, 0, 1].includes(glu)) throw RangeError('缺失谷氨酸受体假设')
    this.glu = glu
    this.model = model
    this.sensory = new Float64Array(model.n)
    this.relay = new Float64Array(model.terms.length)
    this.output = new Float64Array(model.nout)
    this.instant = 0
  }
  signal(value, cut = {}) {
    if (!Number.isFinite(value) || value < 0 || value > 1 + 1e-6) throw Error('口腔水量越界')
    const d = this.model,
      v = this.output,
      r = this.relay,
      u = this.sensory
    const y = cut.taste || cut.phGwater ? 0 : min(1, value)
    if (y === 0 && this.instant === 0) return v
    this.instant = y
    v.fill(0)
    for (let i = 0; i < u.length; i++) u[i] = (d.types[i] === 3 ? cut.PhG3 : cut.PhG4) ? 0 : y
    if (y === 0) {
      r.fill(0)
      return v
    }
    for (let j = 0; j < r.length; j++) {
      const node = d.terms[j]
      let drive = 0
      for (const [i, w] of node.from) drive += u[i] * w
      r[j] = cut.phRelay ? 0 : max(0, tanh(drive))
      const sign =
        node.kind === 'acetylcholine'
          ? 1
          : node.kind === 'gaba'
            ? -1
            : node.kind === 'glutamate'
              ? this.glu
              : 0
      for (const [k, w] of node.to) v[k] += sign * r[j] * w
    }
    for (const [i, k, w] of d.direct) v[k] += u[i] * w
    if (cut.phIN1) v.fill(0, 0, d.nIN)
    if (cut.phCEM) v.fill(0, d.nIN)
    return v
  }
}
export class Aqueous extends Pharynx {
  constructor(digest, glu = 0) {
    super(glu)
    this.digest = digest
  }
  sample(cut) {
    return this.signal(this.digest.pureNL / (this.digest.cavity?.chamberNL ?? mealNL * pumpVolume), cut)
  }
}
export function innervate(a, glu = 0) {
  if (a.brain.feeding.aqueous) throw Error('重复咽部输入')
  a.brain.feeding.aqueous = new Aqueous(a.digest, glu)
}
