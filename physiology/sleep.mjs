// A population model of the slow, common-mode drive to the central complex.
// Direction-tuned EPG dynamics in motor/compass.mjs remain separate.
import db from './sleep.json' with { type: 'json' }
const { exp, expm1, cos, PI, min, max } = Math
const clamp = (x) => min(1, max(0, x))
const day = 86400
const hour = 3600
const turn = 2 * PI
export const clockPeriod = 24 * hour
export const buildup = 8.76 * hour,
  dissipation = 9.51 * hour
const wrap = (t) => ((t % day) + day) % day
const relative = (t) => wrap(t + day / 2) - day / 2
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
export const daytime = (time, offset = 0) => Number(wrap(time - offset) < day / 2)
export const sleepCells = db.groups
// Retain input asymmetries using the population mean contact sum per
// postsynaptic neuron. Uncertain transmitter signs are discussed in essay.md.
function block(key) {
  const [pre, post] = key.split('>')
  const x = db.edges[key]
  const totals = new Float64Array(db.groups[post].length)
  for (let i = 0; i < x.length; i += 3) totals[x[i]] += x[i + 2]
  const norm = mean(totals)
  const weight = new Float64Array(x.length / 3)
  for (let i = 0; i < x.length; i += 3) weight[i / 3] = x[i + 2] / norm
  return (a, b, gain) => {
    for (let i = 0, j = 0; i < x.length; i += 3, j++) b[x[i]] += gain * weight[j] * a[x[i + 1]]
  }
}
const rr = block('er5>er5'),
  rx = block('er5>exr'),
  xr = block('exr>er5')
const re = block('er5>epg'),
  xe = block('exr>epg')
const vec = (k) => new Float64Array(db.groups[k].length)
export class SleepCircuit {
  constructor({ zeitgeber = 0, pressure = 0.14, phase = zeitgeber, period = clockPeriod } = {}) {
    if (
      !Number.isFinite(phase) ||
      !Number.isFinite(zeitgeber) ||
      !Number.isFinite(pressure) ||
      pressure < 0 ||
      pressure > 1 ||
      !Number.isFinite(period) ||
      period <= 0
    )
      throw RangeError('昼夜参数无效')
    this.phase = wrap(phase * hour)
    this.period = period
    this.pressure = pressure
    this.er5 = vec('er5')
    this.exr = vec('exr')
    this.epg = vec('epg')
    this.tmp = vec('er5')
    this.oldLight = daytime(zeitgeber * hour)
    this.activity = this.stimulus = this.ring = this.pressureSignal = this.quiet = this.lastRefresh = 0
    this.lastRefresh = Infinity
    this.depth = 0
    this.wake = 1
    this.light = this.oldLight
    this.recruitment = 0
  }
  updateRings(cut) {
    const p = this.pressure
    // Slow firing envelopes. ER5 recurrence is inhibitory in this specimen.
    // Net ER5 -> EPG sleep drive uses the excitatory effect seen in paired
    // recordings. Which ER5 cells release ACh cannot be inferred here.
    const { er5, exr, epg, tmp } = this
    for (let pass = 0; pass < 3; pass++) {
      tmp.fill(p)
      rr(er5, tmp, -0.28)
      xr(exr, tmp, 0.17)
      for (let i = 0; i < er5.length; i++) er5[i] = cut.ER5 ? 0 : clamp(tmp[i])
      rx(er5, exr.fill(0), 1)
      for (let i = 0; i < exr.length; i++) exr[i] = cut.ExR1 ? 0 : clamp(exr[i])
    }
    epg.fill(0)
    if (!cut.sleepEPG && !cut.EPG) {
      if (!cut.ringEPG) re(er5, epg, 0.8 * (1 + 0.6 * p))
      xe(exr, epg, 0.15)
    }
    this.ring = mean(er5)
    this.recruitment = mean(epg)
    // Parallel dFB and ellipsoid-body components, relative scale unknown.
    this.pressureSignal = 0.5 * p * (cut.dFB ? 0 : 1) + 0.5 * this.recruitment
    this.lastRefresh = 0
  }
  step(seconds, input = {}, cut = {}) {
    if (!(seconds > 0 && seconds <= 60)) throw RangeError('慢时标步长需在 0 至 60 秒内')
    const light = clamp(input.light ?? this.oldLight)
    const edge = light - this.oldLight
    if (!cut.photoreception && edge !== 0) {
      // Entrainment via phase correction on fractionally sampled transitions.
      const target = edge > 0 ? 0 : day / 2
      this.phase = wrap(this.phase + 0.3 * Math.abs(edge) * relative(target - this.phase))
    }
    this.oldLight = this.light = light
    this.phase = wrap(this.phase + (day * seconds) / this.period)
    this.lastRefresh += seconds
    if (this.lastRefresh >= 1) this.updateRings(cut)
    this.clockBias = cut.period ? 0 : 0.1 * cos((turn * (this.phase - 9 * hour)) / day)
    // Mechanosensory pulses and visual danger are inputs, not wake commands.
    const mechanical = cut.sleepTouch ? 0 : clamp(input.vibration ?? 0)
    const acute = max(
      mechanical,
      clamp(input.alarm ?? 0),
      clamp(input.monoamine ?? 0),
      clamp(input.motion ?? 0),
      clamp(input.contact ?? 0),
    )
    this.stimulus = max(acute, this.stimulus * exp(-seconds / 12))
    const lk = cut.LkSleep ? 0 : clamp(input.hunger ?? 0)
    const thirst = clamp(input.thirst ?? 0)
    const excitation = 0.9 * this.stimulus + 0.32 * lk ** 3 + 0.21 * thirst ** 3
    // Smooth recurrent approximation to the two-process threshold gap.
    // The output gates voluntary motor recruitment, never the position.
    const current = this.pressureSignal - 0.368 - this.clockBias + 0.236 * this.activity - excitation
    const target = 1 / (1 + exp(-300 * current))
    this.activity += (target - this.activity) * -expm1(-seconds / (target > this.activity ? 9 : 1.5))
    this.wake = clamp((0.95 - this.activity) / 0.9)
    const sleeping = 1 - this.wake
    this.depth += (sleeping - this.depth) * -expm1(-seconds / (sleeping > this.depth ? 300 : 8))
    const wakeRate = this.wake / buildup,
      sleepRate = sleeping / dissipation
    this.pressure +=
      (wakeRate / (wakeRate + sleepRate) - this.pressure) * -expm1(-seconds * (wakeRate + sleepRate))
    // Read-only staging. Interruptions, physical movement and coma are not sleep.
    this.quiet = this.wake < 0.05 && !input.disabled && !input.moving ? this.quiet + seconds : 0
    return this.wake
  }
}
