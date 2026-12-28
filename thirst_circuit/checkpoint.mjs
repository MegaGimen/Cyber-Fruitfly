// Full-state SHA-256 verified checkpoint & resume for CandidateRoom.
// Uses an in-place data-tree serializer over the deterministic object graph
// created by `factory()`, preserving every live closure binding (including
// IntegratedRoom/DropRoom/Habitat callbacks) while restoring every primitive,
// TypedArray, Array, plain object, Set, Map, and explicit `_rngState` bit-for-bit.
import { Serializer, Deserializer } from 'node:v8'
import { gzipSync, gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { Vector3, Quaternion } from '../unified/rig_math.mjs'
import { WaterTaste } from '../motor/water.mjs'
import { PeerCord, inputGraph } from './peer_cord.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { preparedGraph, usesPreparedGraph } from '../unified/rivals.mjs'
import { UnifiedLocalCircuit } from './candidate.mjs'

const digest = (x) => createHash('sha256').update(x).digest('hex')

// A male's spike network is allocated lazily on presentation of a peer.
// Its read-only connectome is shared across flies. Verify the reconstructed
// compartments as well as the base rows when reopening a pair.
const stamps = new WeakMap()
function graphStamp(g) {
  if (stamps.has(g)) return stamps.get(g)
  const h = createHash('sha256')
  const add = (k, v) => {
    h.update(JSON.stringify([k, v.constructor.name, v.length]))
    h.update(Buffer.from(v.buffer, v.byteOffset, v.byteLength))
  }
  h.update(JSON.stringify([g.n, g.edges, g.contacts]))
  for (const key of ['ptr', 'ids', 'sign', 'motor', 'sensory', 'fanIn', 'links']) add(key, g[key])
  if (g.origins) add('origins', g.origins)
  for (const i of Object.keys(g.arbors ?? {})) add('arbor' + i, g.arbors[i])
  const tag = h.digest('hex')
  stamps.set(g, tag)
  return tag
}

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

function collectPrototypes(rootObj, ctors) {
  const seen = new Set()
  function walk(o) {
    if (o === null || typeof o !== 'object' || ArrayBuffer.isView(o)) return
    if (seen.has(o)) return
    seen.add(o)
    if (o instanceof Set || o instanceof Map) {
      for (const item of o.values()) walk(item)
      return
    }
    const name = o.constructor?.name
    if (name && name !== 'Object' && name !== 'Array' && !ctors.has(name)) {
      ctors.set(name, Object.getPrototypeOf(o))
    }
    if (Array.isArray(o)) {
      for (let i = 0; i < o.length; i++) walk(o[i])
    } else {
      for (const k of Object.keys(o)) walk(o[k])
    }
  }
  walk(rootObj)
}

// Pack every reachable data property (skipping functions & static read-only graph tables).
function packData(rootObj) {
  const seen = new Map()
  const items = []
  function enc(o) {
    if (o === null || typeof o !== 'object') {
      return typeof o === 'function' ? undefined : o
    }
    if (seen.has(o)) return { ref: seen.get(o) }
    const id = items.length
    seen.set(o, id)
    // A solitary animal has no pulsed peer graph. Its recorder must not
    // request graph initialization even when saving the very first state.
    if (o === inputGraph) {
      items.push({ kind: 'PeerInputs', hash: graphStamp(o) })
    } else if (usesPreparedGraph(o) && !o.terminalPolarity && !o.row) {
      items.push({ kind: 'MaleCNS', hash: graphStamp(o) })
    } else if (ArrayBuffer.isView(o)) {
      items.push({ kind: 'ta', view: o })
    } else if (Array.isArray(o)) {
      const row = { kind: 'arr', items: null }
      items.push(row)
      row.items = o.map((v) => (typeof v === 'function' ? { skip: 1 } : enc(v)))
    } else if (o instanceof Set) {
      const row = { kind: 'set', values: null }
      items.push(row)
      row.values = Array.from(o, enc).filter((v) => v !== undefined)
    } else if (o instanceof Map) {
      const row = { kind: 'map', pairs: null }
      items.push(row)
      row.pairs = Array.from(o, ([k, v]) => [enc(k), enc(v)]).filter(
        (p) => p[0] !== undefined && p[1] !== undefined,
      )
    } else {
      const row = { kind: 'obj', type: o.constructor?.name ?? 'Object', fields: [] }
      items.push(row)
      for (const k of Object.keys(o)) {
        const val = o[k]
        if (typeof val === 'function') continue
        // Skip immutable global graph spec (UNIFIED_G) to keep checkpoints tiny & fast
        if (k === 'g' && val && val.rowPtr && val.srcIdx && val.edgeW) continue
        row.fields.push([k, enc(val)])
      }
    }
    return { ref: id }
  }
  const root = enc(rootObj)
  return { root, items }
}

// Restore data tree in place onto a freshly constructed `factory()` instance,
// keeping all closure methods bound to the target instance and copying TypedArrays bit-for-bit.
function applyData(target, payload, ctors) {
  const { root, items } = payload
  const seen = new Map()

  // A late-created alias can appear earlier in the field order than
  // the real owner. For example wings.ltct points to environment.flight
  // only after the first update. Index the already constructed instances
  // before filling any row, preserving their own closure-bound methods.
  const preferred = new Map()
  const visited = new WeakSet()
  function index(v, hint) {
    if (
      !v ||
      typeof v !== 'object' ||
      !('ref' in v) ||
      !hint ||
      typeof hint !== 'object' ||
      ArrayBuffer.isView(hint)
    )
      return
    const row = items[v.ref]
    if (row.kind === 'arr' && Array.isArray(hint)) {
      if (visited.has(hint)) return
      visited.add(hint)
      for (let i = 0; i < Math.min(row.items.length, hint.length); i++) index(row.items[i], hint[i])
    } else if (row.kind === 'obj' && (row.type === 'Object' || hint.constructor?.name === row.type)) {
      if (visited.has(hint)) return
      visited.add(hint)
      if (row.type !== 'Object' && !preferred.has(v.ref)) preferred.set(v.ref, hint)
      for (const [k, x] of row.fields) index(x, hint[k])
    }
  }
  index(root, target)
  function decValue(v, hint) {
    if (v === null || typeof v !== 'object') return v
    if ('skip' in v) return hint
    if (!('ref' in v)) return v
    const id = v.ref
    if (seen.has(id)) return seen.get(id)
    const row = items[id]
    if (row.kind === 'PeerInputs') {
      if (graphStamp(inputGraph) !== row.hash) throw Error('Peripheral input graph changed')
      seen.set(id, inputGraph)
      return inputGraph
    }
    if (row.kind === 'MaleCNS') {
      const g = preparedGraph()
      if (!g || g.terminalPolarity || g.row || graphStamp(g) !== row.hash)
        throw Error('Prepared MaleCNS graph does not match checkpoint')
      seen.set(id, g)
      return g
    }
    if (row.kind === 'ta') {
      if (
        hint &&
        ArrayBuffer.isView(hint) &&
        hint.length === row.view.length &&
        hint.constructor === row.view.constructor
      ) {
        hint.set(row.view)
        seen.set(id, hint)
        return hint
      }
      const copy = new row.view.constructor(row.view)
      seen.set(id, copy)
      return copy
    }
    if (row.kind === 'arr') {
      const arr = Array.isArray(hint) ? hint : []
      seen.set(id, arr)
      arr.length = row.items.length
      for (let i = 0; i < row.items.length; i++) {
        arr[i] = decValue(row.items[i], arr[i])
      }
      return arr
    }
    if (row.kind === 'set') {
      const s = hint instanceof Set ? hint : new Set()
      seen.set(id, s)
      s.clear()
      for (const item of row.values) s.add(decValue(item, undefined))
      return s
    }
    if (row.kind === 'map') {
      const m = hint instanceof Map ? hint : new Map()
      seen.set(id, m)
      // Preserve reference identity of pre-existing constant array keys (e.g. TasteEndings.phase)
      const prevKeys = m.size ? Array.from(m.keys()) : []
      const matchPrevKey = (k) => {
        if (!Array.isArray(k) || !prevKeys.length) return k
        for (const pk of prevKeys) {
          if (Array.isArray(pk) && pk.length === k.length && pk.every((val, i) => val === k[i])) return pk
        }
        return k
      }
      m.clear()
      for (const [k, val] of row.pairs) m.set(matchPrevKey(decValue(k, undefined)), decValue(val, undefined))
      return m
    }
    hint = preferred.get(id) ?? hint
    const hintOk =
      hint &&
      typeof hint === 'object' &&
      !Array.isArray(hint) &&
      (row.type === 'Object' || hint.constructor?.name === row.type)
    const obj = hintOk ? hint : row.type && ctors.has(row.type) ? Object.create(ctors.get(row.type)) : {}
    seen.set(id, obj)
    for (const [k, val] of row.fields) {
      if (typeof obj[k] === 'function') continue
      obj[k] = decValue(val, obj[k])
    }
    return obj
  }

  return decValue(root, target)
}

export function saveCandidate(state, tag) {
  const data = serialize({
    tag,
    node: process.versions.node,
    payload: packData(state),
  })
  return Buffer.concat([Buffer.from(digest(data)), gzipSync(data, { level: 2 })])
}

export function restoreCandidate(bytes, factory, tag) {
  const data = gunzipSync(bytes.subarray(64))
  if (digest(data) !== bytes.subarray(0, 64).toString()) throw Error('损坏的检查点')
  const x = deserialize(data)
  if (x.node !== process.versions.node || x.tag !== tag) throw Error('检查点版本或场景不匹配')
  const target = factory()
  // Rebuild any dynamically emerged adult flies (added via w.emerge() after construction)
  // BEFORE applyData so every dynamic fly gets its full real prototype, UnifiedLocalCircuit.g,
  // TasteEndings, Palate, Integration, and live closures.
  const payload = x.payload
  const rootRow = payload.items?.[payload.root?.ref]
  const wRefField = rootRow?.fields?.find(([k]) => k === 'w')
  const wRow = wRefField ? payload.items[wRefField[1]?.ref] : null
  const dynField = wRow?.fields?.find(([k]) => k === '_dynamicSpawns')
  const dynRow = dynField ? payload.items[dynField[1]?.ref] : null
  if (dynRow?.kind === 'arr' && dynRow.items.length > 0 && target.w?.emerge) {
    const reconstructVal = (v) => {
      if (v === null || typeof v !== 'object' || !('ref' in v)) return v
      const r = payload.items[v.ref]
      if (!r) return undefined
      if (r.kind === 'ta') return new r.view.constructor(r.view)
      if (r.kind === 'arr') return r.items.map(reconstructVal)
      if (r.kind === 'obj') {
        const out = {}
        for (const [fk, fv] of r.fields) out[fk] = reconstructVal(fv)
        return out
      }
      return undefined
    }
    const spawns = dynRow.items.map(reconstructVal)
    for (let i = target.w._dynamicSpawns?.length ?? 0; i < spawns.length; i++) {
      target.w.emerge(spawns[i])
    }
  }
  const ctors = new Map([
    ['NerveCord', NerveCord.prototype],
    ['PeerCord', PeerCord.prototype],
    ['Vector3', Vector3.prototype],
    ['Quaternion', Quaternion.prototype],
    ['WaterTaste', WaterTaste.prototype],
    ['UnifiedLocalCircuit', UnifiedLocalCircuit.prototype],
  ])
  collectPrototypes(target, ctors)
  const restored = applyData(target, payload, ctors)
  for (const a of restored.w?.flies ?? []) {
    if (!a.thirstCandidate) continue
    const f = a.brain.environment?.flight
    if (f && (!Object.hasOwn(f, 'afferents') || (a.brain.wings.ltct && a.brain.wings.ltct !== f)))
      throw Error('Missing initiation binding after restore')
  }
  return restored
}
