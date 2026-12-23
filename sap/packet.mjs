// Same 0.1-ms integrator and all cells. Bind a complete CSR row only when its
// owner emits. Check before the earliest possible delivery at +18 substeps.
export class PacketTable {
  constructor(g) {
    this.source = g
    this.selected = 0
    this.edges = 0
    this.contacts = 0
    this.originals = new Set()
    this.g = { ...g, links: new Uint32Array(0), ptr: new Uint32Array(g.n + 1), arbors: Array(g.n) }
    this.observe = this.observe.bind(this)
  }
  observe(n, width) {
    if (width > 18 || n.graph !== this.g) throw Error('投射尚未准备或模拟时钟不一致')
    for (let j = 0; j < n.nEmitted; j++) {
      const i = n.emitted[j]
      if (this.g.arbors[i] !== undefined) continue
      const raw = this.source
      const row = raw.arbors?.[i] ?? raw.links.subarray(raw.ptr[i], raw.ptr[i + 1])
      this.g.arbors[i] = row
      this.originals.add(raw.ids[i])
      this.selected++
      this.edges += row.length
      for (const q of row) this.contacts += q >>> 18
    }
  }
}
