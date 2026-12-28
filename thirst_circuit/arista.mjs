// The club and arista are approximated as a single damped receiver.
// Adult control flies: free-fluctuation velocity maximum 184 Hz, Q = 1.3
// (doi:10.1007/s00359-014-0960-9). The response gain of 1 at resonance
// is a reference, not a calibration of near-field sound or ciliary strain.
export const acousticRate = 10000
export const acousticPerMs = acousticRate / 1000
export const receiverHz = 184
export const quality = 1.3
const dt = 1 / acousticRate
const { PI, exp, expm1, abs, sqrt, sin, cos, tanh } = Math
const w = 2 * PI * receiverHz
const d = 1 / (2 * quality)
const h = sqrt(1 - d * d)
const a = w * h * dt
const e = exp(-d * w * dt)
const r = (e * sin(a)) / h
const m = e * cos(a)
const pp = m + d * r,
  vv = m - d * r
const dc = -expm1(-2 * PI * 10 * dt)
const split = -expm1(-2 * PI * 100 * dt)
const adapt = -expm1(-dt / 0.025)

export function receiverState() {
  return {
    displacement: 0,
    velocity: 0,
    dc: 0,
    low: 0,
    variance: new Float64Array(2),
    current: new Float64Array(2),
  }
}

// q = omega * displacement (mm/s). Exact evolution under a constant
// particle velocity during a sampling interval, including free decay.
// dq/dt = omega*v, dv/dt = omega*((air-v)/Q-q).
export function mechanicalStep(state, air) {
  const center = air / quality
  const q = state.displacement - center
  const v = state.velocity
  state.displacement = pp * q + r * v + center
  state.velocity = vv * v - r * q
  return state.velocity
}

// Integrate nonlinear receptor release *before* decimating to central
// synaptic time. Sampling a tone at 1 kHz first aliases 800 Hz to 200 Hz.
export function transduceSound(x, wave, offset, cut) {
  let sum = 0
  x.current.fill(0)
  for (let j = 0; j < acousticPerMs; j++) {
    const air = cut.hearing ? 0 : wave[offset + j]
    sum += air * air
    const motion = mechanicalStep(x, air)
    const sample = cut.directReceiver ? air : motion
    x.dc += dc * (sample - x.dc)
    const speed = sample - x.dc
    x.low += split * (speed - x.low)
    for (let c = 0; c < 2; c++) {
      const amplitude = c === 0 ? speed - x.low : x.low
      x.variance[c] += adapt * (amplitude * amplitude - x.variance[c])
      x.current[c] += tanh(abs(amplitude) / sqrt(0.1 * 0.1 + (cut.joStatic ? 0 : x.variance[c]))) / acousticPerMs
    }
  }
  return sum
}
