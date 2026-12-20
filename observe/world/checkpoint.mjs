// Node-only experiment checkpoints. A caller supplies the same deterministic
// factory as the original run. Do not deserialize third-party files.
import { Serializer, Deserializer } from 'node:v8'
// DefaultSerializer copies each TypedArray separately. The leg oscillators
// require overlapping views of the same state and input buffers.
function serialize(o) {
  const s = new Serializer()
  s.writeHeader()
  s.writeValue(o)
  return s.releaseBuffer()
}
function deserialize(buf) {
  const d = new Deserializer(buf)
  d.readHeader()
  return d.readValue()
}
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { WaterTaste } from '../../motor/water.mjs'
const digest = (x) => createHash('sha256').update(x).digest('hex')
const schema = 'cyber-physical-1'
function context(w) {
  const { runtime, solver } = w.rig
  const names = { runtime, solver, geometry: runtime.G, model: solver.runtime.G, graph: runtime.graph }
  for (const [i, f] of solver.flies.entries()) {
    names['pose' + i] = f.d.qpos
    names['velocity' + i] = f.d.qvel
  }
  if (w.drift) names.drift = w.drift
  if (w.rig.options.customize) names.customize = w.rig.options.customize
  return Object.fromEntries(Object.entries(names).filter(([, v]) => v != null))
}
function plant(w) {
  const s = w.rig.solver
  return {
    world: w,
    operators: s.flies.map((f) => ({ s: f.s, reflex: f.reflex, halteres: f.halteres, start: f.d.start })),
  }
}
function shape(w) {
  const { mj, graph } = w.rig.runtime,
    s = w.rig.solver
  return JSON.stringify({
    schema,
    node: process.versions.node,
    mj: mj.mj_version(),
    scene: w.rig.options.id,
    graph: graph ? [graph.n, graph.edges, graph.contacts] : null,
    sex: w.flies.map((a) => a.sex),
    dims: [s.m.nq, s.m.nv, s.m.nu, s.m.ngeom],
    options: w.rig.options,
    walls: w.boxes ?? [],
    bounds: w.bounds,
  })
}
function pack(x, ctx, ctors) {
  const external = new Map(Object.entries(ctx).map(([k, v]) => [v, k]))
  const seen = new Map(),
    items = []
  function enc(o) {
    if (o === null || !['object', 'function'].includes(typeof o)) return o
    if (external.has(o)) return { ext: external.get(o) }
    if (typeof o === 'function') throw Error('非可移植的回调 ' + o.name)
    if (seen.has(o)) return { ref: seen.get(o) }
    const id = items.length
    seen.set(o, id)
    const row = { type: o.constructor.name }
    items.push(row)
    if (ctors) ctors.set(row.type, Object.getPrototypeOf(o))
    if (ArrayBuffer.isView(o)) row.array = ctors ? null : o
    else if (o instanceof Set) row.values = Array.from(o, enc)
    else if (o instanceof Map) row.pairs = Array.from(o, ([k, v]) => [enc(k), enc(v)])
    else row.fields = Object.keys(o).map((k) => [k, enc(o[k])])
    return { ref: id }
  }
  const root = enc(x)
  return { root, items }
}
function unpack(payload, ctx, ctors) {
  const { root, items } = payload
  const objects = items.map((row) => {
    if (row.array) return row.array
    if (row.type === 'Map') return new Map()
    if (row.type === 'Set') return new Set()
    if (row.type === 'Array') return []
    if (!ctors.has(row.type)) throw Error('未知检查点类型 ' + row.type)
    return Object.create(ctors.get(row.type))
  })
  const dec = (o) => (o === null || typeof o !== 'object' ? o : 'ext' in o ? ctx[o.ext] : objects[o.ref])
  items.forEach((row, i) => {
    const dest = objects[i]
    if (row.fields) for (const [k, v] of row.fields) dest[k] = dec(v)
    if (row.values) for (const v of row.values) dest.add(dec(v))
    if (row.pairs) for (const [k, v] of row.pairs) dest.set(dec(k), dec(v))
  })
  return dec(root)
}
const caches = ['xpos', 'xipos', 'xmat', 'geom_xpos', 'geom_xmat', 'sensordata', 'actuator_force', 'qacc']
export function save(w) {
  const { mj } = w.rig.runtime,
    s = w.rig.solver
  const spec = mj.mjtState.mjSTATE_INTEGRATION.value
  const buf = new mj.DoubleBuffer(mj.mj_stateSize(s.m, spec))
  let values
  try {
    mj.mj_getState(s.m, s.d, buf, spec)
    values = buf.GetView().slice()
  } finally {
    buf.delete()
  }
  const snapshot = serialize({
    shape: shape(w),
    values,
    // At step boundaries feedback uses the last solver evaluation, not a
    // second forward pass at the new qpos.
    cache: Object.fromEntries(caches.map((k) => [k, s.d[k].slice()])),
    gains: s.m.actuator_gainprm.slice(),
    bias: s.m.actuator_biasprm.slice(),
    dt: s.opt.timestep,
    state: pack(plant(w), context(w)),
  })
  return Buffer.concat([Buffer.from(digest(snapshot)), gzipSync(snapshot, { level: 2 })])
}
export function restore(bytes, factory) {
  const payload = gunzipSync(bytes.subarray(64))
  if (digest(payload) !== bytes.subarray(0, 64).toString()) throw Error('损坏的检查点')
  const x = deserialize(payload),
    empty = factory()
  const solver = empty.rig.solver,
    { mj } = empty.rig.runtime
  try {
    if (shape(empty) !== x.shape) throw Error('检查点版本或场景不匹配')
    const ctx = context(empty),
      ctors = new Map([['WaterTaste', WaterTaste.prototype]])
    pack(plant(empty), ctx, ctors)
    const { world: w, operators } = unpack(x.state, ctx, ctors)
    const { m, d } = solver
    m.actuator_gainprm.set(x.gains)
    m.actuator_biasprm.set(x.bias)
    solver.opt.timestep = x.dt
    solver.weather(w.rig.air)
    if (w.boxes) solver.walls = w.boxes
    const spec = mj.mjtState.mjSTATE_INTEGRATION.value
    const values = Array.from(x.values)
    mj.mj_setState(m, d, values, spec)
    mj.mj_forward(m, d)
    mj.mj_setState(m, d, values, spec)
    for (const [k, v] of Object.entries(x.cache)) d[k].set(v)
    for (const [i, b] of solver.flies.entries()) {
      const { s, reflex, halteres, start } = operators[i]
      if (start !== b.d.start) throw Error('关节时间原点不匹配')
      Object.assign(b, { s, reflex, halteres })
    }
    return w
  } catch (e) {
    solver.dispose()
    throw e
  }
}

// A portable state tree for the multirate model. Use only checkpoints
// created by this experiment, the same runtime and the same factory.
export function saveTree(o, tag) {
  const data = serialize({ tag, node: process.versions.node, state: pack(o, {}) })
  return Buffer.concat([Buffer.from(digest(data)), gzipSync(data, { level: 2 })])
}
export function restoreTree(bytes, factory, tag) {
  const data = gunzipSync(bytes.subarray(64))
  if (digest(data) !== bytes.subarray(0, 64).toString()) throw Error('损坏的检查点')
  const x = deserialize(data)
  if (x.node !== process.versions.node || x.tag !== tag) throw Error('检查点版本或场景不匹配')
  const ctors = new Map([['WaterTaste', WaterTaste.prototype]])
  pack(factory(), {}, ctors)
  return unpack(x.state, {}, ctors)
}
