// Candidate early visual filter for exploratory flight. This is a local
// graded response. R1–R6 to L2 contact counts come from the male specimen.
// Its downstream effect on the OA proxy has not been established in vivo.
import wiring from './front.json' with { type: 'json' }
import ref from '../results/world/contrast-reference.json' with { type: 'json' }
const { max, min, tanh, PI, expm1, LN2 } = Math
const rad = PI / 180
const fields = wiring.fields.map(([, , , az, el]) => [Math.round((az * rad) / 0.154) + 3, el * rad])
const n = wiring.lamina.length
const reference = wiring.links.reduce((t, [, , c]) => t + c, 0) / n
export const halfLife = ref.medianHalfLifeS
const cap = (x) => max(0, min(1, x))

export class FrontalContrast {
  constructor(half = halfLife) {
    if (!Number.isFinite(half) || half <= 0) throw RangeError('Invalid contrast integration time')
    // The measured half-decay is that of the published mean calcium
    // signal. It sets a candidate envelope rather than a membrane time.
    this.rate = -expm1((-0.01 * LN2) / half)
    this.projection = new Float64Array(n)
    this.baseline = new Float64Array(n)
    this.phasic = new Float64Array(n)
    this.columns = new Float64Array(7)
    this.top = new Float64Array(7)
    this.bottom = new Float64Array(7)
    this.contrast = new Float64Array(fields.length)
    this.input = this.tone = this.transient = this.response = 0
  }
  column(k, amplitude, upper, lower) {
    this.columns[k] = amplitude
    this.top[k] = upper
    this.bottom[k] = lower
  }
  sample(input) {
    // A nearer surface is represented as a darker region of the frontal
    // image. Smooth each silhouette over approx. one ommatidial spacing.
    this.input = input
    const { projection, baseline, phasic, contrast, columns } = this
    for (let i = 0; i < fields.length; i++) {
      const [k, el] = fields[i]
      const visible = cap(0.5 + (this.top[k] - el) / 0.09) * cap(0.5 + (this.bottom[k] + el) / 0.09)
      contrast[i] = columns[k] * visible
    }
    projection.fill(0)
    for (const [src, dst, count] of wiring.links) projection[dst] += count * contrast[src]
    let level = 0,
      peak = 0
    for (let j = 0; j < n; j++) {
      // R1–R6 hyperpolarization in a dark step releases lamina neurons
      // from histaminergic inhibition. Normalization and gain are estimated.
      const v = tanh(projection[j] / reference)
      const off = max(0, v - baseline[j])
      phasic[j] = off
      baseline[j] += this.rate * (v - baseline[j])
      level += v
      peak += off
    }
    this.tone = level / n
    this.transient = peak / n
    // Same instantaneous upper limit as the original static model.
    // Location, time since landing and flight counts never enter this path.
    this.response = input * (level > 0 ? peak / level : 1)
    return this.response
  }
}
