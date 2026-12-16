// Conductance model from Hürkey et al., Nature (2023), Methods,
// Supplementary Tables 2–4. Units: mV, ms, nF, µS, nA. No spike reset.
// The effective input current of the intact connectome is NOT measured.
import { vec } from './connect.mjs'
const { exp } = Math
const Q = 0.0392
const c = 0.13,
  gNa = 0.4312,
  gL = 0.008624,
  ek = -72,
  ena = 55,
  el = -60
const gShab = 0.13768216
export const weakGap = 0.0000435
// Voltage tables accelerate the four RK4 stages without binning time or
// forcing phase. Linear interpolation with 0.01 mV spacing.
const low = -105,
  high = 65,
  scale = 100,
  n = (high - low) * scale + 1
const table = vec(n * 6)
function rates(x, z) {
  const v = Q * z * x
  return [1 / (1 + exp(-v)), 0.2 * (exp(0.38 * v) + exp(-0.62 * v))]
}
for (let i = 0; i < n; i++) {
  const v = low + i / scale
  const m = rates(v + 33, 3)[0],
    h = rates(v + 39.14, 5.2),
    b = rates(v + 42.14, 1.1056)
  table.set([gL * (v - el), gNa * m ** 3 * (v - ena), h[0], h[1], b[0], b[1]], i * 6)
}
const N = 10
function slope(state, current, field, gap, gK) {
  // Five DLM neurons in each hemithorax. Diffusive coupling conserves charge.
  for (let k = 0; k < N; k += 5) {
    const sum = state[k] + state[k + 1] + state[k + 2] + state[k + 3] + state[k + 4]
    for (let i = k; i < k + 5; i++) {
      const v = state[i],
        h = state[i + N],
        b = state[i + N * 2]
      const t = (v - low) * scale,
        j = t | 0,
        d = t - j,
        s = 1 - d,
        l = 6 * j
      const leak = s * table[l] + d * table[l + 6]
      const sodium = (s * table[l + 1] + d * table[l + 7]) * (1 - h)
      const potassium = gK * b * b * b * b * (v - ek)
      field[i] = (current[i] - leak - sodium - potassium + gap * (sum - 5 * v)) / c
      field[i + N] = (s * table[l + 2] + d * table[l + 8] - h) * (s * table[l + 3] + d * table[l + 9])
      field[i + 2 * N] = (s * table[l + 4] + d * table[l + 10] - b) * (s * table[l + 5] + d * table[l + 11])
    }
  }
}
export class DLM {
  constructor() {
    this.state = vec(N * 3)
    this.current = vec(N)
    this.work = vec(N * 3)
    this.field = vec(N * 3)
    this.total = vec(N * 3)
    this.gK = gShab
    for (let i = 0; i < N; i++) this.setVoltage(i, -60)
  }
  setVoltage(i, v) {
    this.state[i] = v
    this.state[N + i] = rates(v + 39.14, 5.2)[0]
    this.state[2 * N + i] = rates(v + 42.14, 1.1056)[0]
  }
  ms(gap = weakGap, steps = 10) {
    const { state, current, field, work, total, gK } = this,
      dt = 1 / steps
    let events = 0
    for (let sub = 0; sub < steps; sub++) {
      slope(state, current, field, gap, gK)
      for (let j = 0; j < 30; j++) {
        total[j] = field[j]
        work[j] = state[j] + 0.5 * dt * field[j]
      }
      slope(work, current, field, gap, gK)
      for (let j = 0; j < 30; j++) {
        total[j] += 2 * field[j]
        work[j] = state[j] + 0.5 * dt * field[j]
      }
      slope(work, current, field, gap, gK)
      for (let j = 0; j < 30; j++) {
        total[j] += 2 * field[j]
        work[j] = state[j] + dt * field[j]
      }
      slope(work, current, field, gap, gK)
      for (let j = 0; j < 30; j++) {
        const next = state[j] + (dt / 6) * (total[j] + field[j])
        if (j < N && state[j] < -20 && next >= -20) events |= 1 << j
        state[j] = next
      }
    }
    if (!Number.isFinite(state[0] + state[5])) throw Error('DLM integration left voltage range')
    return events
  }
}
