// This observer has no neural or mechanical outputs. It distinguishes lift
// from jumps, contact chatter and wingbeats with the feet still on the ground.
// A reference FlyBody adult weighs about 9.66 μN. Require measured upward
// fluid impulse averaging at least 30% of that weight before confirmation.
export const supportThreshold = 0.3 * 0.98462147 * 9.81
export class FlightRecord {
  constructor() {
    this.starts = []
    this.total = 0
    this.air = 0
    this.clear = 0
    this.contact = 0
    this.lastZ = 1.32
    this.displacement = 0
    this.impulse = 0
    this.meanSupport = 0
    this.unconfirmed = 0
    this.candidate = false
    this.sustained = false
    this.airborne = false
  }
  update(tick, z, supported, stroke, alive, verticalMicroN) {
    if (!Number.isFinite(verticalMicroN)) throw Error('缺少垂直气动力采样')
    const free = alive && !supported && stroke > 0.25
    if (free) {
      if (this.contact > 8 || !this.clear) {
        this.origin = this.lastZ
        this.first = tick
        this.clear = 0
        this.impulse = 0
        this.candidate = false
        this.displacement = 0
        this.sustained = false
      }
      this.contact = 0
      this.clear++
      this.impulse += 0.01 * verticalMicroN
      this.meanSupport = this.impulse / (0.01 * this.clear)
      this.displacement = Math.max(this.displacement, z - this.origin)
      this.candidate = !this.sustained && this.clear >= 5 && this.displacement >= 0.75
      if (this.candidate && this.meanSupport >= supportThreshold) {
        this.candidate = false
        this.sustained = true
        this.starts.push(this.first)
        this.total++
        this.air += this.clear - 1
        if (this.starts.length > 120) this.starts.shift()
      }
      if (this.sustained) this.air++
    } else {
      this.meanSupport = 0
      this.contact++
      if (this.candidate && this.contact === 9) {
        this.unconfirmed++
        this.candidate = false
      }
      if (this.contact > 8) this.sustained = false
      if (supported) this.lastZ = z
    }
    this.airborne = free && this.sustained
  }
}
