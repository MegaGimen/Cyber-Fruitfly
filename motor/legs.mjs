// Thoracic VNC. Six independent E1 -> E2 -> I1 -> E1 loops. Only the
// synapse counts and cell-size estimates in the core come from the EM graph.
import net from './projections.json' with { type: 'json' }
import { vec, vector, project as P, clip, leg, gain, types, mean, settle } from './connect.mjs'
const { tanh, cos, sin, atan2, abs, max, hypot } = Math
const { size, w } = net.rhythm
const N = size.length
const weights = w.map((row) => Float64Array.from(row, (x) => x * 0.03))
const columns = w.map((r) => Uint8Array.from(r.flatMap((v, i) => (v ? [i] : []))))
const flex = types.legMN.map((t) => /flexor|anterior rotator|promotor/.test(t))
const nLeg = leg.legMN
const rotator = types.legMN.map((t, i) =>
  [2, 3].includes(nLeg[i]) && t.includes('rotator') ? (t.includes('posterior') ? 1 : -1) : 0,
)
const reversePool = types.legMN.map((t, i) =>
  t === (nLeg[i] < 2 ? 'Ti extensor MN' : 'Ti flexor MN') ? 1 : 0,
)
const adjacent = [
  [1, 2],
  [0, 3],
  [0, 3, 4],
  [1, 2, 5],
  [2, 5],
  [3, 4],
]
const init = (n, x) => vec(n).fill(x)
const tau = 20 // ms
const wrap = (x) => atan2(sin(x), cos(x))
const regularity = 0.003
// Integrate the published rate nonlinearity (midpoint, dt 1 ms).
function slope(rate, ext, k) {
  for (let i = 0; i < N; i++) {
    const ci = columns[i],
      wi = weights[i]
    let v = ext[i]
    for (let u = 0; u < ci.length; u++) v += wi[ci[u]] * rate[ci[u]]
    const a = v / size[i] - 7.5
    k[i] = ((a > 0 ? 200 * tanh(a / 200) : 0) - rate[i]) / tau
  }
}
function silence(r, cut) {
  if (cut.E2) for (let i = 3; i < 20; i += 3) r[i] = 0
  if (cut.E1) for (let i = 2; i < 20; i += 3) r[i] = 0
  if (cut.DNg100) r[0] = r[1] = 0
  if (cut.DNb08) r.fill(0, 20, 24)
  if (cut.aux) r.fill(0, 24)
  if (cut.I2) r.fill(0, 30, 36)
  if (cut.E3) r.fill(0, 36, 42)
}
export class Legs {
  constructor() {
    this.state = vec(N)
    this.tmp = vec(N)
    this.k = vec(N)
    this.ext = vec(N)
    this.touchActive = false
    this.tla = vector('tla')
    this.mdn = vector('mdn')
    this.lbl = vector('lbl')
    this.cross = vector('reverseIN')
    this.tangent = vec(4)
    this.touchIN = vector('touchIN')
    this.touchCurrent = vector('touchIN')
    this.tactile = vec(2)
    this.control = vec(4)
    this.revInput = vector('legMN')
    this.rev = vec(6)
    this.r = this.state.subarray(0, 20)
    this.alt = this.state.subarray(20, 24)
    this.aux = this.state.subarray(24)
    this.auxIn = this.ext.subarray(24)
    this.pre = vector('pre')
    this.pIn = vector('pre')
    this.mn = vector('legMN')
    this.mIn = vector('legMN')
    this.inner = vector('legMN')
    this.outer = vector('legMN')
    this.steer = vec(4)
    this.sense = vec(18)
    this.recruit = vec(6)
    this.phase = vec(6)
    this.rate = vec(6)
    this.base = vec(6)
    this.dc = vec(6)
    this.ac = vec(6)
    this.delta = vec(6)
    this.env = vec(6)
    this.posture = vector('posture')
    this.postureMN = vector('legMN')
    this.lean = vec(2)
    this.swing = vec(6)
    this.lag = vec(6)
    this.centre = vec(6)
    this.impulse = vec(6)
    this.short = vec(6)
    this.long = vec(6)
    this.coupling = vec(6)
    this.stride = init(6, 1)
    this.activity = 0
    this.feedback = init(6, 1)
    this.extension = vec(6)
    this.landing = vector('legMN')
    this.foot = vec(6)
    this.force = vec(6)
    this.load = init(6, 1)
    this.support = 1
  }
  touchDrive(s, cut) {
    const { tactile, control, mdn, tla, lbl, cross, rev, revInput } = this
    // Anterior cuticle compression. Thoracic responses are gated during flight.
    const gate = clip(s.foot)
    tactile[0] = (s.bristleL || 0) * gate
    tactile[1] = (s.bristleR || 0) * gate
    // Zero is an exact fixed point before the first contact.
    if (!this.touchActive && tactile[0] === 0 && tactile[1] === 0) return
    this.touchActive = true
    P['bristles>tla'](tactile, control.fill(0), 1 / 180)
    settle(tla, control, 0.52, cut.TLA ? 0 : 1)
    P['tla>mdn'](tla, control.fill(0), 1 / 39)
    settle(mdn, control, 0.27, cut.MDN ? 0 : gate)
    const aff = this.touchCurrent.fill(0)
    P['tla>touchIN'](tla, aff, 1 / 90)
    P['mdn>touchIN'](mdn, aff, 1 / 280)
    settle(this.touchIN, aff, 0.37, cut.touchIN ? 0 : 1)
    P['tla>walkDN'](tla, control.fill(0))
    P['mdn>walkDN'](mdn, control)
    P['touchIN>walkDN'](this.touchIN, control)
    for (let i = 0; i < 4; i++) this.tangent[i] += 0.34 * (tanh(control[i] / 52) - this.tangent[i])
    P['mdn>lbl'](mdn, control.fill(0), 1 / 165)
    settle(lbl, control, 0.19, cut.LBL40 ? 0 : 1)
    P['mdn>reverseIN'](mdn, control.fill(0), 1 / 215)
    P['lbl>reverseIN'](lbl, control, 1 / 100)
    settle(cross, control, 0.18, cut.IN07B010 ? 0 : 1)
    P['mdn>legMN'](mdn, revInput.fill(0))
    P['lbl>legMN'](lbl, revInput)
    P['reverseIN>legMN'](cross, revInput)
    // Net extension of the front tibiae and flexion of the posterior tibiae
    // oppose the usual stance. Gains for the three lever systems are estimates.
    control.fill(0)
    this.extension.fill(0)
    for (let i = 0; i < revInput.length; i++) if (reversePool[i]) this.extension[nLeg[i]] += revInput[i]
    for (let i = 0; i < 6; i++) {
      const x = this.extension[i] / (i < 2 ? 11 : i < 4 ? 36 : 105)
      rev[i] += 0.085 * ((cut.legMN ? 0 : tanh(x)) - rev[i])
    }
  }
  steerDrive(left, right, cut) {
    // DNa02 recruits mostly inhibitory ipsilateral premotor cells. DNg13
    // branches on the opposite side. Decode each signed footprint separately.
    const { steer, pIn, short, long } = this
    for (let k = 0; k < 2; k++) {
      steer.fill(0)
      const enabled = k === 0 ? !cut.DNa02 : !cut.DNg13
      steer[2 * k] = enabled ? max(0, left + this.tangent[2 * k]) : 0
      steer[2 * k + 1] = enabled ? max(0, right + this.tangent[2 * k + 1]) : 0
      const ar = k === 0 ? short : long,
        m = k === 0 ? this.inner : this.outer
      P['walkDN>pre'](steer, pIn.fill(0), 0.005)
      for (let j = 0; j < pIn.length; j++) pIn[j] = tanh(pIn[j])
      P['pre>legMN'](pIn, m.fill(0))
      P['walkDN>legMN'](steer, m)
      ar.fill(0)
      for (let j = 0; j < m.length; j++) ar[nLeg[j]] -= m[j]
    }
    for (let i = 0; i < 6; i++) {
      // Inferred antagonistic function of the pools, not a measurement of force.
      const shortening = tanh(short[i] / 820)
      const lengthening = tanh(long[i] / 440)
      this.stride[i] = clip(1 - 0.67 * shortening + 0.24 * lengthening, 0.23, 1.5)
    }
  }
  feedbackDrive(cut) {
    const { sense, swing, feedback, phase, ext } = this
    for (let i = 0; i < 6; i++) {
      // Afferent bins for chordotonal organs, load and joint limits.
      const load = feedback[i],
        m = this.recruit[i]
      sense[i] = m * (1 + cos(phase[i])) * 0.5
      sense[6 + i] = load
      sense[12 + i] = m * max(0, cos(phase[i]) - 0.65) * 2.85
    }
    if (cut.proprioception) sense.fill(0)
    ext.fill(0)
    P['legCS>cpg'](sense, ext, 0.034)
    P['legCS>rhythmIN'](sense, this.auxIn, 0.015)
    for (let j = 20; j < 24; j++) ext[j] = cut.DNb08Input ?? 0
    // Hypothesis: release a local return stroke when neighbours bear load.
    // The trade-off between load and local activation is kept separate from
    // the EM contacts. No phase assignment or common phase clock.
    for (let i = 0; i < 6; i++) {
      const adj = adjacent[i]
      let help = 0
      for (let k = 0; k < adj.length; k++) help += swing[adj[k]]
      this.coupling[i] = cut.coupling || cut.proprioception ? 0 : help / adj.length
      const z = 4 + 3 * i
      ext[z] += this.coupling[i] * size[z] * -8
    }
  }
  central(drive, cut) {
    const tempo = this.tempo ?? 1
    const { state: r, k, tmp, ext } = this
    const descending = cut.DNg100 ? 0 : drive
    ext[0] += descending
    ext[1] += descending
    for (let n = 0; n < 5; n++) {
      slope(r, ext, k)
      for (let i = 0; i < N; i++) tmp[i] = r[i] + k[i] * 0.5 * tempo
      silence(tmp, cut)
      slope(tmp, ext, k)
      for (let i = 0; i < N; i++) r[i] += k[i] * tempo
      silence(r, cut)
    }
  }
  motor(cut) {
    const { pre, pIn, mn, mIn, r, alt, sense, rate } = this
    P['cpg>pre'](r, pIn.fill(0))
    P['rhythmIN>pre'](this.aux, pIn)
    P['rhythmDN>pre'](alt, pIn)
    P['legCS>pre'](sense, pIn, 0.5)
    for (let i = 0; i < pre.length; i++) {
      const x = (pIn[i] * gain.pre[i]) / 130 - 1
      pre[i] += 0.42 * ((x > 0 && !cut.legPremotor ? 35 * tanh(x / 35) : 0) - pre[i])
    }
    P['cpg>legMN'](r, mIn.fill(0))
    P['pre>legMN'](pre, mIn)
    P['rhythmIN>legMN'](this.aux, mIn)
    P['rhythmDN>legMN'](alt, mIn)
    P['legCS>legMN'](sense, mIn, 0.75)
    rate.fill(0)
    for (let i = 0; i < mn.length; i++) {
      const z = (mIn[i] * gain.legMN[i]) / 110 - 1
      mn[i] += 0.54 * ((z > 0 ? 60 * tanh(z / 60) : 0) - mn[i])
      if (cut.legMN || cut.leg === nLeg[i]) mn[i] = 0
      rate[nLeg[i]] += mn[i] * (flex[i] ? 1 : 0.4)
    }
  }
  decode(cut, ground) {
    // Local E1 with a causal lag provides phase. Motor-pool modulation gates
    // the excursion. Tonic motor firing alone cannot push the body.
    const { r, rate, phase, swing, lag, base, env, delta, load, force, feedback } = this
    for (let i = 0; i < 6; i++) {
      const j = 2 + 3 * i
      this.dc[i] += 0.085 * (rate[i] - this.dc[i])
      this.ac[i] += 0.21 * (abs(rate[i] - this.dc[i]) - this.ac[i])
      const value = r[j]
      base[i] += 0.087 * (value - base[i])
      const a = value - base[i]
      lag[i] += 0.39 * (a - lag[i])
      const b = lag[i] * 2.05 - a * 0.94
      const radius = hypot(a, b)
      env[i] += 0.21 * (radius - env[i])
      const prev = phase[i]
      phase[i] = atan2(b, a)
      const d = wrap(phase[i] - prev)
      const contract = clip(radius / (env[i] + regularity)) * tanh(env[i] / 0.56)
      delta[i] += 0.35 * (clip(d, -0.3, 0.8) * contract - delta[i])
      this.recruit[i] = cut.legMN || cut.leg === i ? 0 : clip(delta[i] / 0.22) * tanh(this.ac[i] / 1.8)
      // Relative foot motion and contact from the same neuromuscular signal.
      // During stance the tarsus travels backwards relative to the thorax.
      const c = cos(phase[i]),
        s = sin(phase[i])
      const stride = this.stride[i] * this.recruit[i] * (1 - 2.15 * this.rev[i])
      const pad = clip(0.57 + 1.36 * c)
      load[i] = 1 - this.recruit[i] * (1 - pad)
      const offset = -0.72 * stride * s
      force[i] = clip((this.foot[i] - offset) / 0.005, -60, 60) * pad
      this.foot[i] = offset
      const measured = typeof ground === 'number' ? load[i] * ground : ground[i]
      feedback[i] += 0.52 * (measured - feedback[i])
      this.centre[i] += 0.12 * (r[j + 2] - this.centre[i])
      const release = tanh((r[j + 2] - this.centre[i]) * 0.58) * (0.75 + 0.25 * feedback[i])
      swing[i] += 0.75 * (release - swing[i])
    }
  }
  postureDrive(long, cut) {
    const { posture, postureMN, lean } = this
    // Competing T2 coxa pools. The two muscle gains are inferred. No stimulus
    // angle, jump direction or selected movement reaches the motor decoder.
    if (lean[0] === 0 && lean[1] === 0 && mean(long) === 0) return
    P['long>posture'](long, posture.fill(0))
    for (let i = 0; i < posture.length; i++)
      posture[i] = cut.posture ? 0 : tanh((posture[i] * gain.posture[i]) / 145)
    P['posture>legMN'](posture, postureMN.fill(0))
    for (let j = 0; j < 2; j++) {
      let q = 0
      for (let i = 0; i < rotator.length; i++)
        if (rotator[i] && nLeg[i] === 2 + j) {
          const posterior = rotator[i] > 0
          q += max(0, tanh(postureMN[i] / (posterior ? 32 : 6))) * (posterior ? 0.25 : -0.5)
        }
      lean[j] += 0.48 * ((cut.legMN ? 0 : q) - lean[j])
    }
  }
  landingDrive(land) {
    const { pIn, landing, extension } = this
    extension.fill(0)
    if (land[0] === 0 && land[1] === 0 && land[2] === 0 && land[3] === 0) return
    P['land>pre'](land, pIn.fill(0), 0.007)
    P['pre>legMN'](pIn, landing.fill(0))
    P['land>legMN'](land, landing)
    for (let i = 0; i < landing.length; i++) {
      if (types.legMN[i] === 'Ti extensor MN' || types.legMN[i] === 'Ta levator MN')
        extension[nLeg[i]] += max(0, landing[i])
    }
    for (let i = 0; i < 6; i++) extension[i] = tanh(extension[i] / 68)
  }
  update(advance, left, right, ground, cut = {}) {
    this.steerDrive(left, right, cut)
    // Endogenous input to DNb08 is not calibrated. Let recurrent inputs
    // drive it, with an optional independent stimulation for dissection.
    const input = cut.walk ? 0 : 375 * tanh(advance * 4.7)
    for (let k = 0; k < 2; k++) {
      this.feedbackDrive(cut)
      this.central(input, cut)
      this.motor(cut)
      this.decode(cut, ground)
      for (let j = 0; j < 6; j++) this.impulse[j] = (k ? this.impulse[j] : 0) + this.force[j] * 0.5
    }
    this.activity = mean(this.recruit)
    this.support = mean(this.load)
    return this
  }
}
