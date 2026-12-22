// Optional whole MaleCNS event network. Recurrent updates port the lazy
// subthreshold equations in doomfly/doom/kernel.cpp. One matrix can be shared
// by multiple flies, but each animal has its own synaptic and voltage state.
const Mask = (1 << 18) - 1
const { exp, round, max, min, fround } = Math

function check(flag, why) {
  if (!flag) throw new Error('中枢数据异常 · ' + why)
}
const hex = (bytes) => Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
async function verified(spec, load) {
  const data = await load(spec.file)
  check(data.byteLength === spec.raw, spec.file)
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data)
    check(hex(digest) === spec.contentHash, spec.file + ' SHA-256')
  }
  return data
}
export async function connectome(index, load, progress = () => {}, cached = null) {
  const { n, edges } = index
  check(n === 165122 && edges === 25563197 && index.parts.length === 15, '图版本')
  const input = await verified(index.nodes, load)
  const header = new Uint32Array(input, 0, 3)
  check(header[0] === 0x314e4643 && header[1] === n && header[2] === edges, '节点头')
  const ptr = new Uint32Array(input, 12, n + 1)
  const ids = new Uint32Array(input, 16 + 4 * n, n)
  const sign = new Float32Array(input, 16 + 8 * n, n)
  const motor = new Uint8Array(input, 16 + 12 * n, n)
  const sensory = new Uint8Array(input, 16 + 13 * n, n)
  check(ptr[0] === 0 && ptr[n] === edges, 'CSR')
  for (let i = 0; i < n; i++) check(ptr[i] <= ptr[i + 1] && Math.abs(sign[i]) <= 1.001, '出度或递质')
  const links = cached ?? new Uint32Array(edges)
  check(links instanceof Uint32Array && links.length === edges, '连接缓存长度')
  let contacts = 0,
    one = 0,
    row = 0
  for (const piece of index.parts) {
    const b = await verified(piece, load)
    const [magic, start, end, count, bytes] = new Uint32Array(b, 0, 5)
    check(
      magic === 0x31454643 && row === start && end > start && end <= n && ptr[end] - ptr[start] === count,
      '分段头',
    )
    const u = new Uint8Array(b)
    let p = 20,
      q = p + bytes
    for (let i = start; i < end; i++) {
      let dest = 0
      for (let e = ptr[i]; e < ptr[i + 1]; e++) {
        let v = u[p++]
        if (v >= 128) {
          let shift = 7,
            t
          v &= 127
          do {
            t = u[p++]
            v |= (t & 127) << shift
            shift += 7
          } while (t >= 128 && shift < 28)
        }
        dest += v
        let w = u[q++]
        if (w >= 128) w = (w & 127) | (u[q++] << 7)
        w++
        if (dest >= n || w < 1 || w > 4095) throw Error('连接索引异常')
        const edge = dest | (w << 18)
        if (cached) {
          if (links[e] !== edge) throw Error('连接缓存与原始分段不一致')
        } else links[e] = edge
        contacts += w
        one += +(w === 1)
      }
    }
    check(p === 20 + bytes && q === u.length, '分段长度')
    row = end
    progress(ptr[end] / edges)
  }
  check(row === n && one === index.singles && contacts === index.contacts, '突触计数')
  const fanIn = new Uint32Array(n)
  for (let i = 0; i < edges; i++) fanIn[links[i] & Mask] += links[i] >>> 18
  return { n, edges, ptr, ids, sign, motor, sensory, links, contacts, one, fanIn }
}

// The delay of 18 substeps is shorter than the 22-step refractory period.
// Consequently each cell can be in the FIFO at most once.
const av = Float64Array.from({ length: 512 }, (_, i) => exp((-0.1 * i) / 20))
const ag = Float64Array.from({ length: 512 }, (_, i) => exp((-0.1 * i) / 5))
const slots = 19
export class NerveCord {
  constructor(graph, gain = 0.275, load = Infinity, depression = 0) {
    this.graph = graph
    const n = graph.n
    this.v = new Float32Array(n)
    this.g = new Float32Array(n)
    this.refractory = new Uint8Array(n)
    this.current = new Float32Array(n)
    this.last = new Float64Array(n).fill(-1)
    this.clock = 0
    this.active = new Uint32Array(n)
    this.flags = new Uint8Array(n)
    this.size = 0
    this.spikes = new Uint16Array(n)
    this.queue = new Uint32Array(n + 1)
    this.pending = new Uint32Array(slots)
    this.head = 0
    this.tail = 0
    this.silent = new Uint8Array(n)
    this.gain = gain
    this.efficacy = Float32Array.from(graph.fanIn, (x) => load / (load + x) || 1)
    this.used = new Float32Array(n)
    this.emission = new Float64Array(n)
    this.depression = depression
    this.afferents = 0
    this.fired = 0
    this.efferent = 0
    this.visited = 0
    this.distinct = 0
    this.seen = new Uint8Array(n)
    this.emitted = new Uint32Array(n)
    this.nEmitted = 0
  }
  settle(i, time) {
    let d = time - this.last[i]
    if (d <= 0) return
    this.last[i] = time
    const r = this.refractory[i]
    if (r) {
      this.refractory[i] = max(0, r - d)
      d -= min(d, r - 1)
    }
    if (d > 0) {
      const a = d < 512 ? av[d] : exp(-0.005 * d)
      const b = d < 512 ? ag[d] : exp(-0.02 * d)
      this.v[i] = a * this.v[i] + (1 - a) * this.current[i] + (this.g[i] * (a - b)) / 3
      this.g[i] *= b
    }
  }
  activate(i) {
    if (this.flags[i]) return
    this.flags[i] = 1
    this.active[this.size++] = i
  }
  inject(i, x) {
    x = fround(x)
    if (x === this.current[i]) return
    this.settle(i, this.clock - 1)
    this.current[i] = x
    this.activate(i)
  }
  voltage(i) {
    this.settle(i, this.clock - 1)
    return this.v[i] - 52
  }
  // Compact one 10 ms window for the history buffer. Up to five spikes
  // are possible per cell in this window. The top two flags mark cell class.
  raster() {
    const out = new Uint32Array(this.nEmitted)
    const { sensory, motor } = this.graph
    for (let j = 0; j < out.length; j++) {
      const i = this.emitted[j]
      out[j] = i | (this.spikes[i] << 18) | (sensory[i] << 24) | (motor[i] << 25)
    }
    return out
  }
  advance(steps = 100) {
    const { graph, active, flags, spikes, current, refractory, v, g, queue, pending, silent } = this
    const { sign, ptr, links, motor, sensory } = graph
    const { last } = this,
      a = av[1],
      b = ag[1]
    for (let j = 0; j < this.nEmitted; j++) spikes[this.emitted[j]] = 0
    this.nEmitted = 0
    let counts = 0,
      ms = 0,
      inputs = 0,
      events = 0
    for (let k = 0; k < steps; k++, this.clock++) {
      const now = this.clock,
        t = now % slots,
        f = (now + 18) % slots,
        initial = this.size
      let kept = 0,
        first = this.tail
      for (let j = 0; j < initial; j++) {
        const i = active[j]
        // The active set usually advances by exactly one step. Use the
        // same floating-point operations as settle() without the lookup.
        if (!refractory[i] && last[i] === now - 1) {
          last[i] = now
          v[i] = a * v[i] + (1 - a) * current[i] + (g[i] * (a - b)) / 3
          g[i] *= b
        } else this.settle(i, now)
        if (!silent[i] && v[i] > 7 && refractory[i] === 0) {
          queue[this.tail] = i
          if (++this.tail === queue.length) this.tail = 0
          pending[f]++
          if (!spikes[i]) this.emitted[this.nEmitted++] = i
          spikes[i]++
          counts++
          ms += motor[i]
          inputs += sensory[i]
          if (!this.seen[i]) {
            this.seen[i] = 1
            this.distinct++
          }
        }
        if (!silent[i] && (v[i] > 7 || current[i] > 7 || current[i] + g[i] > 7)) active[kept++] = i
        else flags[i] = 0
      }
      this.size = kept
      for (let j = 0; j < pending[t]; j++) {
        const src = queue[this.head]
        if (++this.head === queue.length) this.head = 0
        let w = this.gain * sign[src]
        if (this.depression) {
          const remaining = 1 - this.used[src] * exp(-(now - this.emission[src]) / 1400)
          this.used[src] = 1 - remaining * (1 - this.depression)
          this.emission[src] = now
          w *= remaining
        }
        if (!w) continue
        // A cell with reconstructed local arbors may distribute its
        // anatomical contacts across multiple release sites. All other
        // emitters share the original, read-only CSR without copying it.
        const local = graph.arbors?.[src]
        const start = local ? 0 : ptr[src]
        const end = local ? local.length : ptr[src + 1]
        const row = local ?? links
        // Optional target-specific terminal classes in isolated receptor
        // experiments. The default and the original edge counts are unchanged.
        const polarity = graph.terminalPolarity?.[src]
        events += end - start
        for (let z = start; z < end; z++) {
          const packed = row[z],
            id = packed & Mask
          this.settle(id, now)
          if (!refractory[id] && !silent[id]) {
            const release = polarity ? polarity[z - start] * w : w
            g[id] += release * (packed >>> 18) * this.efficacy[id]
            this.activate(id)
          }
        }
      }
      pending[t] = 0
      while (first !== this.tail) {
        const i = queue[first]
        v[i] = g[i] = 0
        refractory[i] = 22
        if (++first === queue.length) first = 0
      }
    }
    this.fired = counts
    this.afferents = inputs
    this.efferent = ms
    this.visited = events
    return counts
  }
}
