// Probe the distinction between a shift of firing odds and response rate.
// The only input to the correction is the previous recruitment evidence.
// Light itself still arrives through the original L3 and Tm9 populations.
const logFactor = Math.log(15)
const adaptive = (Base) =>
  class Saturation extends Base {
    afferents(b, s, cut) {
      const old = this.dimGain
      const z = 17 * (this.evidence - this.threshold)
      this.dimGain = 1 + (this.fraction * Math.log1p((14 / 15) * Math.exp(z))) / logFactor
      super.afferents(b, s, cut)
      this.dimGain = old
    }
  }
export function modify(w, fraction) {
  if (fraction == null) return w
  for (const a of w.flies) {
    const f = a.brain.environment.flight
    if (f.dimGain !== 0.5 || fraction < 0 || fraction > 1) throw Error('invalid baseline or test setting')
    const Target = adaptive(f.constructor)
    Object.setPrototypeOf(f, Target.prototype)
    f.fraction = fraction
  }
  return w
}
