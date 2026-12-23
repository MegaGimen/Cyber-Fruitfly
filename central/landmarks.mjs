// This module only decodes anatomy and visualizes the captured frame.
// DA1 subcompartments use the matching il3LN6 body at its original point.
import spec from './atlas.json' with { type: 'json' }
export { spec }
export const nodeMask = (1 << 18) - 1
export function bodyIndex(code) {
  const id = code & nodeMask
  return id < spec.n ? id : spec.parents[(id - spec.n) >> 1]
}
export function label(atlas, code) {
  const id = code & nodeMask
  const i = bodyIndex(code)
  const suffix = id < spec.n ? '' : (id - spec.n) & 1 ? ' · DA1 右局部' : ' · DA1 左局部'
  return {
    index: i,
    body: atlas.ids[i],
    name: atlas.labels[atlas.names[i]] + suffix,
    count: (code >> 18) & 63,
  }
}
export async function decodeAtlas(buffer, subtle = globalThis.crypto?.subtle) {
  const guard = (x) => {
    if (!x) throw Error('骨架数据不匹配')
  }
  guard(buffer.byteLength === spec.raw)
  const [magic, cloud, n] = new Uint32Array(buffer, 0, 3)
  guard(magic === 0x414e4643 && cloud === spec.landmarks && n === spec.n)
  if (subtle) {
    const key = new Uint8Array(await subtle.digest('SHA-256', buffer))
    guard(Array.from(key, (x) => x.toString(16).padStart(2, '0')).join('') === spec.contentHash)
  }
  let offset = 12
  const get = (array, n) => {
    const data = new array(buffer, offset, n)
    offset += data.byteLength
    return data
  }
  const ids = get(Uint32Array, n),
    trace = get(Int16Array, cloud * 3),
    centres = get(Int16Array, n * 3),
    names = get(Uint16Array, n)
  const labels = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset)))
  guard(labels.length === spec.labels)
  for (const x of names) guard(x < spec.labels)
  return { ids, trace, centres, names, labels }
}
// Rotation about the original sample centre, shared by the background and
// the current frame. Orthographic projection uses the original 1/8 µm units.
export function project(yaw, tilt) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.cos(tilt),
    v = Math.sin(tilt)
  return (a, k, p) => {
    const x = a[k] / 8 - 390,
      y = 250 - a[k + 1] / 8,
      z = 500 - a[k + 2] / 8
    p[0] = c * x + s * (v * y + u * z)
    p[1] = v * z - u * y
  }
}
