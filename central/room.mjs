// Join the two existing preparations at their sensory input and motor ports.
// Do not borrow an efferent response from the smaller taste graph.
import { preparedGraph } from '../unified/rivals.mjs'
import { Sensilla, TipAfferents } from '../bristle/pores.mjs'
import { JointAfferents } from '../dew/receptor.mjs'
import { bind, validate } from '../sap/whole.mjs'
import { linkLobes } from '../bristle/link.mjs'
import { type } from '../sap/domain.mjs'
import frequency from '../dew/hz.json' with { type: 'json' }
import mb from '../mushroom/nodes.json' with { type: 'json' }
const tested = new WeakSet()
const extras = ['GNG175', 'GNG229', 'GNG087', 'GNG054', 'GNG089']
function attach(w, a, g, pores) {
  if (a.palate.shared || a.central || a.palate.primary.steps) throw Error('不能合并一个已经运行的神经个体')
  const key = w.cfg.seed ?? 4119
  const field = pores ? new Sensilla(key, pores) : null
  const Receptors = field ? TipAfferents : JointAfferents
  const p = (a.palate.primary = new Receptors({
    field,
    map: key % 8,
    phase: key / 2 ** 32,
    waterHz: frequency.Cameron.wild,
  }))
  for (const label of extras) p.records.push([label, type(label)])
  const shared = a.sex === 'M'
  const port = bind(a, g, { shared, load: true, dep: true })
  a.central = { shared, port, field }
  linkLobes(w, a, { field })
}
export function join(w, pores = null) {
  const g = preparedGraph()
  if (!tested.has(g)) {
    validate(g)
    for (const x of mb.cells) if (g.ids[x.index] !== x.body) throw Error('蘑菇体记录细胞不一致')
    tested.add(g)
  }
  for (const a of w.flies) attach(w, a, g, pores)
  const emerge = w.emerge.bind(w)
  w.emerge = (initial) => {
    const a = emerge(initial)
    attach(w, a, g, pores)
    return a
  }
  return w
}
export function readCord(a) {
  const { shared, port } = a.central,
    n = port.cns,
    p = a.palate.primary
  const { dendrites, state } = a.palate.lobes
  if (n.clock !== 100 * p.steps || (shared && (a.rival.core !== n || a.rival.steps !== p.steps)))
    throw Error('重复的感觉时钟')
  const cluster = {}
  for (const [label, list] of Object.entries(mb.groups))
    cluster[label] = list.reduce((z, i) => z + n.spikes[i], 0)
  return {
    shared,
    clock: n.clock,
    fired: n.fired,
    active: n.nEmitted,
    distinct: n.distinct,
    afferent: n.afferents,
    efferent: n.efferent,
    water: p.counts.LB3a ?? 0,
    cluster,
    bend: state.bend.slice(),
    activeBristles: dendrites.active,
    applied: Math.max(...dendrites.bend),
    bristle: dendrites.output.slice(),
  }
}
