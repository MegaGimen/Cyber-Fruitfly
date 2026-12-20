const mix = (y, x, tau, dt) => y + (x - y) * -Math.expm1(-dt / tau)
// Times in seconds from the ACF fits in Álvarez-Salvado et al. Table 1.
// The arena is normalized to a nominal 10% vinegar stimulus, not measured ppm.
export class OdorHistory {
  constructor() {
    this.on = this.fast = this.slow = this.baseline = this.offBase = this.off = 0
  }
  update(pn, dt, cut) {
    const input = pn * 10
    const on = input / (7.3 + this.baseline + input),
      off = input / (0.6 + this.offBase + input)
    this.on = mix(this.on, on, 0.72, dt)
    this.fast = mix(this.fast, off, 0.62, dt)
    this.slow = mix(this.slow, off, 4.84, dt)
    this.baseline = mix(this.baseline, input, 9.8, dt)
    this.offBase = mix(this.offBase, input, 10.08, dt)
    this.off = cut.odorHistory ? 0 : Math.max(0, this.slow - this.fast)
    return cut.odorHistory ? 1 : 1 / (1 + this.baseline / 7.3)
  }
}

// Parallel left-right gradient and wind navigation channels. Large
// contrast reduces reliance on PFNa-derived upwind orientation. Gain and
// convergence site are hypotheses. No target position is represented.
export function pursuitMix(b, wind, cut, active) {
  const focus = active && !cut.noContrast ? 1 - Math.exp(-4 * Math.tanh(2120 * b.olf) ** 2) : 0
  const confirm = b.compass.confidence * (1 - focus)
  const steering = (1 + 0.32 * b.compass.turnGain) * wind * (0.12 + 0.88 * b.hunger) * (1 - focus)
  return b.food * Math.tanh(2120 * b.olf) * (1 - 0.62 * confirm) + steering
}
