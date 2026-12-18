// Coarse chemistry/brain snapshots stay on the original 10 ms timeline.
// A second bounded ring holds exact half-ms MuJoCo configurations, allowing
// close-up examination without re-running or modifying an old trial.
import { Timeline } from '../history.mjs'
const { min, max, floor, ceil, round, atan2 } = Math
export const posesPerTick = 20
const qtime = 0.0005
function sampled(a, row) {
  const [x, y, z, w, i, j, k] = row
  return {
    ...a,
    x: 10 * x,
    y: 10 * y,
    z: 10 * z - 1.32,
    thoraxHeight: 10 * z,
    yaw: atan2(2 * (i * j + w * k), 1 - 2 * (j * j + k * k)),
    up: 1 - 2 * (i * i + j * j),
    qpos: row,
  }
}
export class BodyLog extends Timeline {
  constructor(w, seconds = 60, subSeconds = 6) {
    super(w, seconds)
    this.capacityFine = Math.max(1, Math.floor(subSeconds * 100))
    this.poses = new Array(this.capacityFine)
    this.part = 0
  }
  advance() {
    const fresh = this.tick === this.end
    this.part = 0
    super.advance()
    if (fresh) {
      const data = this.w.flies.map((a) => a.physical.micro)
      this.poses[this.tick % this.capacityFine] = { tick: this.tick, data }
    }
  }
  setFoodAside(away) {
    if (!this.latest || !this.w.rig.setFoodAside(away)) return false
    this.record()
    return true
  }
  get latest() {
    return this.tick === this.end && !this.part
  }
  get fineStart() {
    return max(this.first, this.end - this.capacityFine)
  }
  get time() {
    return (this.tick * posesPerTick + (this.part ? this.part - posesPerTick : 0)) * qtime
  }
  seek(n) {
    this.part = 0
    super.seek(n)
  }
  fine(dir) {
    if (this.tick < this.fineStart || (this.tick === this.fineStart && dir < 0)) {
      this.seek(this.tick + dir)
      return
    }
    const target = max(this.first * posesPerTick, round(this.time / qtime) + dir)
    if (target > this.end * posesPerTick) this.advance()
    this.seek(ceil(target / posesPerTick))
    this.part = target % posesPerTick
  }
  rows() {
    const rec = this.poses[this.tick % this.capacityFine]
    return rec?.tick === this.tick ? rec.data : null
  }
  sample(index, brain, animate = false) {
    const sample = super.sample(index, brain)
    const rows = this.rows()
    sample.t = this.time
    sample.part = this.part
    sample.fineStart = this.fineStart
    if (rows && this.part) {
      sample.flies = sample.flies.map((a, i) => {
        // A newly emerged fly has no prior subframes in its birth tick.
        if (!rows[i]) return a
        const n = a.qpos.length
        return sampled(a, rows[i].slice((this.part - 1) * n, this.part * n))
      })
    }
    if (animate && rows) sample.subframes = rows
    return sample
  }
  detail(index) {
    const data = super.detail(index)
    const a = this.sample(index, false)
    const displayed = a.flies[index] || a.flies[0]
    data.neuralSeconds = data.seconds
    data.seconds = a.t
    data.pose = { ...displayed, leg: [...displayed.leg], qpos: [...displayed.qpos] }
    data.part = this.part
    return data
  }
}
