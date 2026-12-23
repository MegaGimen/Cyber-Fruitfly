// Keep the published, byte-verified graph pages in their original format.
// Decode a complete outbound row on first use. Eviction changes no voltage,
// spike, connectivity, cell order or simulation clock.
const valid = (p, why) => {
  if (!p) throw Error('连接表校验失败 · ' + why)
}
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
async function matches(bytes, spec, digest) {
  if (bytes.byteLength !== spec.raw) return false
  return !digest || hex(await digest('SHA-256', bytes)) === spec.contentHash
}
function io(op, store, bytes, position) {
  let n = 0
  while (n < bytes.length) {
    const m = store[op](bytes.subarray(n), { at: position + n })
    if (!Number.isInteger(m) || m <= 0 || m > bytes.length - n) throw Error('连接表缓存读写不完整')
    n += m
  }
}
// One allocation per cached row. Keep tiny and empty rows under a separate
// entry count so both the table and object overhead stay bounded.
function cached(n, decode, budget, stats) {
  const values = new Array(n)
  const queue = new Uint32Array(Math.min(n, 8192))
  let first = 0,
    count = 0
  return (i) => {
    if (values[i] !== undefined) return values[i]
    valid(i >= 0 && i < n && Number.isInteger(i), '源细胞')
    const v = decode(i)
    stats.decodes++
    if (v.byteLength > budget) return v
    while (count && (stats.bytes + v.byteLength > budget || count >= queue.length)) {
      const j = queue[first]
      first = (first + 1) % queue.length
      count--
      stats.bytes -= values[j].byteLength
      values[j] = undefined
      stats.evictions++
    }
    queue[(first + count++) % queue.length] = i
    stats.bytes += v.byteLength
    stats.maxBytes = Math.max(stats.maxBytes, stats.bytes)
    values[i] = v
    return v
  }
}
const cap = (bytes, h) => new Uint32Array(bytes.buffer, bytes.byteOffset, h)
const asArray = (data) => (data instanceof Uint8Array ? data : new Uint8Array(data))
export async function packed(
  index,
  load,
  progress = () => {},
  { store = null, budget = 12 * 1024 * 1024 } = {},
) {
  const { n, edges, parts } = index
  valid(n === 165122 && edges === 25563197 && parts.length === 15, '图版本')
  const digest = globalThis.crypto?.subtle?.digest?.bind(globalThis.crypto.subtle)
  if (store && !digest) throw Error('缺少缓存摘要校验')
  const stats = {
    resident: !store,
    reads: 0,
    write: 0,
    downloaded: 0,
    hits: 0,
    decodes: 0,
    evictions: 0,
    bytes: 0,
    maxBytes: 0,
  }
  const chunks = []
  let disk = 0
  const fileSize = store ? store.getSize() : 0
  async function obtain(part) {
    let data = null
    if (store && disk + part.raw <= fileSize) {
      const previous = new Uint8Array(part.raw)
      io('read', store, previous, disk)
      if (await matches(previous, part, digest)) {
        data = previous
        stats.hits++
      }
    }
    if (!data) {
      data = asArray(await load(part.file))
      valid(await matches(data, part, digest), part.file)
      stats.downloaded++
      if (store) {
        io('write', store, data, disk)
        stats.write += data.length
      }
    }
    disk += part.raw
    return data
  }
  const raw = await obtain(index.nodes)
  const head = cap(raw, 3)
  valid(head[0] === 0x314e4643 && head[1] === n && head[2] === edges, '节点')
  const ptr = new Uint32Array(raw.buffer, raw.byteOffset + 12, n + 1)
  const ids = new Uint32Array(raw.buffer, raw.byteOffset + 16 + 4 * n, n)
  const sign = new Float32Array(raw.buffer, raw.byteOffset + 16 + 8 * n, n)
  const motor = new Uint8Array(raw.buffer, raw.byteOffset + 16 + 12 * n, n)
  const sensory = new Uint8Array(raw.buffer, raw.byteOffset + 16 + 13 * n, n)
  valid(ptr[0] === 0 && ptr[n] === edges, '行数')
  for (let i = 0; i < n; i++) valid(ptr[i] <= ptr[i + 1] && Math.abs(sign[i]) <= 1.001, '索引或递质')
  const from = new Uint32Array(n),
    strength = new Uint32Array(n),
    size = new Uint32Array(n),
    weights = new Uint32Array(n)
  const shard = new Uint8Array(n)
  const fanIn = new Uint32Array(n)
  let contacts = 0,
    one = 0,
    row = 0,
    largest = 0
  for (const [k, part] of parts.entries()) {
    const at = disk
    const u = await obtain(part)
    const [magic, start, end, total, payload] = cap(u, 5)
    valid(
      magic === 0x31454643 &&
        row === start &&
        start === part.first &&
        end === part.after &&
        end > start &&
        end <= n &&
        total === ptr[end] - ptr[start] &&
        total === part.edges,
      '分段',
    )
    if (!store) chunks.push(u)
    let p = 20,
      q = 20 + payload
    for (let i = start; i < end; i++) {
      let dest = 0
      const begin = p,
        base = q
      for (let z = ptr[i]; z < ptr[i + 1]; z++) {
        let a = u[p++]
        if (a >= 128) {
          a = a & 127
          let b = u[p++]
          a |= (b & 127) << 7
          if (b >= 128) {
            b = u[p++]
            valid(b < 128, '目标增量')
            a |= b << 14
          }
        }
        dest += a
        let w = u[q++]
        if (w >= 128) w = (w & 127) | (u[q++] << 7)
        ++w
        valid(dest < n && w >= 1 && w <= 4095, '突触')
        fanIn[dest] += w
        contacts += w
        one += +(w === 1)
      }
      shard[i] = k
      from[i] = begin + (store ? at : 0)
      strength[i] = base + (store ? at : 0)
      size[i] = p - begin
      weights[i] = q - base
      largest = Math.max(largest, p - begin + q - base)
    }
    valid(p === 20 + payload && q === u.length, '数据块长度')
    row = end
    progress(ptr[end] / edges)
  }
  valid(row === n && one === index.singles && contacts === index.contacts, '全图统计')
  if (store) {
    if (fileSize > disk) store.truncate(disk)
    if (stats.write) store.flush()
    valid(store.getSize() === disk, '缓存长度')
  }
  const buffer = store ? new Uint8Array(largest) : null
  const decode = (i) => {
    const out = new Uint32Array(ptr[i + 1] - ptr[i])
    let p = from[i],
      q = strength[i]
    const u = store ? buffer : chunks[shard[i]]
    if (store) {
      io('read', store, buffer.subarray(0, size[i]), p)
      io('read', store, buffer.subarray(size[i], size[i] + weights[i]), q)
      stats.reads += size[i] + weights[i]
      p = 0
      q = size[i]
    }
    const limit = p + size[i],
      end = q + weights[i]
    let id = 0
    for (let j = 0; j < out.length; j++) {
      let v = u[p++]
      if (v >= 128) {
        const b = u[p++]
        v = (v & 127) | ((b & 127) << 7)
        if (b >= 128) v |= u[p++] << 14
      }
      id += v
      let w = u[q++]
      if (w >= 128) w = (w & 127) | (u[q++] << 7)
      out[j] = id | ((w + 1) << 18)
    }
    valid(p === limit && q === end, '单行长度')
    return out
  }
  return {
    n,
    ptr,
    ids,
    sign,
    motor,
    sensory,
    fanIn,
    edges,
    contacts,
    one,
    links: new Uint32Array(0),
    row: cached(n, decode, budget, stats),
    pageInfo: stats,
  }
}
