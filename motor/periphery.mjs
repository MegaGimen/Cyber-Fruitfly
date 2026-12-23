// Central projections are signed by the presynaptic transmitter estimate.
// All time constants, sensitivities and tonic inputs are hypotheses. Each
// specimen index maps to the original MaleCNS bodyId in periphery.json.
import { humidityOpponent } from './hygro.mjs'
import { Thermal } from './thermal.mjs'
import net from './periphery.json' with { type: 'json' }
const { exp, min, max, abs, tanh } = Math
const clip = (v) => min(1, max(0, v))
const logistic = (x) => 1 / (1 + exp(-x))
const cell = (k) => net.groups[k].map((i) => net.cells[i])
const vec = (k) => new Float64Array(net.groups[k].length)
const makeProjection = (k) => {
  const e = net.edges[k],
    src = cell(k.split('>')[0])
  const w = Float64Array.from(e)
  for (let i = 0; i < e.length; i += 3) w[i + 2] *= src[e[i + 1]][3]
  return (a, b, gain) => {
    b.fill(0)
    for (let i = 0; i < w.length; i += 3) b[w[i]] += a[w[i + 1]] * w[i + 2]
    for (let j = 0; j < b.length; j++) b[j] = tanh(b[j] / gain)
  }
}
const P = Object.fromEntries(Object.keys(net.edges).map((k) => [k, makeProjection(k)]))
const index = cell('receptors').map((c) => net.channels.indexOf(c[1]) * 2 + c[2] - 1)
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
class Chain {
  constructor() {
    this.receptors = vec('receptors')
    this.pn = vec('pn')
    this.bridge = vec('bridge')
    this.dNa02 = vec('dNa02')
  }
  project(values, balanced) {
    for (let j = 0; j < index.length; j++) {
      const k = index[j]
      this.receptors[j] = balanced ? 0.5 * (values[k & ~1] + values[k | 1]) : values[k]
    }
    P['receptors>pn'](this.receptors, this.pn, 780)
    P['pn>bridge'](this.pn, this.bridge, 70)
    P['bridge>dNa02'](this.bridge, this.dNa02, 300)
    return this.dNa02[0] - this.dNa02[1]
  }
}
export class EnvironmentCircuit {
  constructor() {
    this.thermal = new Thermal()
    this.temporal = new Chain()
    this.opponent = new Chain()
    this.sensory = new Chain()
    this.common = new Chain()
    this.janu = 0
    this.ir8a = [0,0]
    this.rate = new Float64Array(8)
    this.adapt = [NaN, NaN]
    this.input = [0, 0]
    this.avoid = this.hot = this.cool = this.moist = this.dry = 0
    this.turn = 0
    this.pfl = vec('pfl2')
    this.lal = vec('lal')
    this.speed = vec('speed')
    this.stop = vec('speed')
    this.outer = vec('dNg13')
    this.inner = vec('dNa03')
    this.halt = vec('halt')
    this.fatigue = this.pace = this.arousal = this.brake = this.offset = 0
    this.songAdapt = 0
    this.tarsal = new Float64Array(6)
    this.sugarAdapt = new Float64Array(6)
    this.sugarTurn = 0
    this.segment = 0
    this.delay = 0
    this.social = 0
    this.bias = 0
    this.landing = 0
    this.moving = 0
  }
  taste(s, cut) {
    // Ascending and segmental leg taste pathways are functionally
    // distinct. Only contact at the labella can deliver liquid.
    let ascending = 0,
      local = 0,
      lateral = 0
    for (let i = 0; i < 6; i++) {
      const input = cut.taste || cut.tarsus ? 0 : s.tarsal[i]
      this.tarsal[i] += (input > this.tarsal[i] ? 0.55 : 0.15) * (input - this.tarsal[i])
      const v = this.tarsal[i]
      this.sugarAdapt[i] += 0.021 * (v - this.sugarAdapt[i])
      const adaptation = cut.sugarAdapt ? 1 : exp(-2.85 * this.sugarAdapt[i])
      ascending = max(ascending, v * (0.35 + 0.65 * adaptation))
      local = max(local, v * adaptation)
      lateral += (i % 2 ? -1 : 1) * v
    }
    const oral = cut.taste || cut.labellar ? 0 : s.sweet
    this.sugarTurn += 0.16 * ((1 - oral) * tanh(lateral * 1.6) - this.sugarTurn)
    this.segment += 0.28 * (max(oral, cut.stGRN ? 0 : local) - this.segment)
    return max(oral, cut.atGRN ? 0 : ascending)
  }
  sense(s, cut) {
    for (let i = 0; i < 2; i++) {
      const t = s.temperature[i],
        h = s.humidity[i]
      const x = this.adapt[i]
      if (!Number.isFinite(x)) {
        this.adapt[i] = t
        this.input[i] = t
      }
      this.input[i] += 0.28 * (t - this.input[i])
      this.adapt[i] += 0.021 * (this.input[i] - this.adapt[i])
      const change = this.input[i] - this.adapt[i]
      const warm = logistic((this.input[i] - 26) * 1.35),
        cold = logistic((21.5 - this.input[i]) * 1.15)
      const leftCut = (!i && cut.leftArista) || (i && cut.rightArista)
      this.rate[i] = cut.hot || cut.thermo || leftCut ? 0 : clip(0.8 * warm + 0.65 * warm * tanh(3 * change))
      this.rate[2 + i] =
        cut.cool || cut.thermo || leftCut ? 0 : clip(0.85 * cold - 0.65 * cold * tanh(3 * change))
      this.rate[4 + i] = cut.dry || cut.hygro ? 0 : clip((55 - h) / 36) * 0.19
      this.rate[6 + i] = cut.moist || cut.hygro ? 0 : clip((h - 40) / 58) * (0.06 + 0.6 * s.thirst)
    }
    if (this.moisture && s.waterLips) this.moisture.sense(s, cut, this.rate, this.ir8a)
    this.hot = 0.5 * (this.rate[0] + this.rate[1])
    this.cool = 0.5 * (this.rate[2] + this.rate[3])
    this.dry = 0.5 * (this.rate[4] + this.rate[5])
    this.moist = 0.5 * (this.rate[6] + this.rate[7])
    // A common-mode pathway estimates the left/right bias of this one specimen.
    // It sees exactly the same total input, including sensory cuts.
    const raw = this.sensory.project(this.rate, false)
    const baseline = this.common.project(this.rate, true)
    const k = this.thermal.update(this.input, this.rate, cut)
    const dynamic =
      this.temporal.project(this.thermal.spatial, false) - this.opponent.project(this.thermal.spatial, true)
    this.avoid = raw - baseline + k * dynamic
    let opponent = 0
    if (s.waterLips) {
      const contrast = this.moisture ? this.moisture.contrast : humidityOpponent(s,cut,this.rate,this.ir8a)
      if (!cut.hygroOpponent) opponent = contrast
      // Janu-like population, no assigned anatomical path to the flight pool.
      const gain=s.waterValue??0
      const seeking = cut.Janu ? 0 : s.thirst * (s.biT ?? 0) * (1+gain) * clip(this.moist - .2*(1-.87*gain))
      this.janu += .18 * (seeking - this.janu)
    }
    this.turn += 0.22 * ((cut.heatBridge ? 0 : tanh(155 * this.avoid + (8 + 110 * this.janu / (.06 + this.moist)) * opponent)) - this.turn)
    return this.turn
  }
}

// Slow LAL drive modulates locomotor vigor through contact-count projections.
// The fluctuating input and the mapping from odor history to population
// activity are inferred. They do not contain an action schedule.
EnvironmentCircuit.prototype.premotor = function (b, s, cut) {
  const odor = clip(b.pn * 5)
  this.social += 0.15 * (clip(12 * s.social) - this.social)
  this.moving += 0.09 * (s.motion - this.moving)
  this.landing += 0.22 * (clip(s.near + 0.75 * s.surface) * clip(s.stroke) - this.landing)
  const contrast = s.flowSide
  const obstacle = clip(max(s.wallL, s.wallR, s.front))
  this.bias += 0.14 * (obstacle * tanh(6 * contrast + 0.5 * b.wander + 2 * this.bias) - this.bias)
  this.delay += 0.018 * (odor - this.delay)
  this.offset += 0.054 * (clip((this.delay - odor) * 3) - this.offset)
  this.pace += 0.026 * (s.noise - this.pace)
  this.arousal += 0.058 * (s.diffuse - this.arousal)
  this.fatigue += 0.007 * (b.activity - this.fatigue)
  const steering = abs(b.steer)
  const motivated = clip(this.janu + b.food + b.goal + b.olf * b.olf + b.alarm + s.touch + this.hot + this.cool)
  const fluctuation = this.pace * 3
  const current =
    1.85 * this.fatigue +
    fluctuation +
    0.51 * this.brake -
    0.98 * motivated +
    0.3 * this.offset +
    0.13 * steering
  const halt = logistic(10 * (current - 0.97))
  for (let i = 0; i < this.pfl.length; i++) {
    this.pfl[i] = cut.PFL2 ? 0 : clip(0.12 + 0.52 * steering + 0.35 * halt + 0.45 * this.offset)
  }
  P['pfl2>lal'](this.pfl, this.lal, 440)
  if (cut.LAL073) this.lal.fill(0)
  P['lal>speed'](this.lal, this.speed, 55)
  P['lal>dNg13'](this.lal, this.outer, 220)
  P['lal>dNa03'](this.lal, this.inner, 33)
  this.halt.fill(cut.halt ? 0 : halt)
  P['halt>speed'](this.halt, this.stop, 520)
  this.brake += 0.144 * (clip(-mean(this.stop) * 0.99 - 0.25 * mean(this.speed)) - this.brake)
  this.imprecision = 0.42 * this.arousal + 1.3 * this.offset * this.arousal
  this.explore = (2.1 * this.arousal + this.imprecision) * exp(-3.5 * (b.food + b.goal + this.janu))
  this.steerGain = clip(1 + 0.18 * mean(this.outer) + 0.14 * mean(this.inner))
  this.vigor = clip(1 + 0.34 * mean(this.speed))
}

// Effective membrane relaxation driven by traced chemical contacts. Separate
// summed premotor groups for pulse and sustained courtship wing recruitment.
export class CourtshipWings {
  constructor() {
    this.pmp = vec('pmp')
    this.pcSong = vec('pcSong')
    this.songIN = vec('songIN')
    this.modulation = 0
    this.pulsePhase = 0
    this.sinePhase = 0
    this.pressure = 0
    this.pip = vec('pip')
    this.tn = vec('tn')
    this.dpr = vec('dpr')
    this.vpr = vec('vpr')
    this.hg = vec('hg')
    this.u = vec('tn')
    this.v = vec('tn')
    this.echo = vec('tn')
    this.bias = 0
    this.left = 0
    this.right = 0
    this.phase = 0
  }
  update(b, cut) {
    const { pip, tn, dpr, vpr, hg, u, v, echo } = this
    const intention = cut.song ? 0 : b.songMotor
    const side = tanh(2.8 * b.visual + 2.2 * b.steer + 2.0 * this.bias + 1.3 * b.spontaneous)
    this.bias += 0.13 * (side - this.bias)
    pip[0] = intention * (1 + 0.6 * this.bias)
    pip[1] = intention * (1 - 0.6 * this.bias)
    // LC10a reaches pMP2 via 51 anatomical candidates. The pC1
    // population is a proxy for sexual drive, not an identified P1 subset.
    const { pmp, pcSong, songIN } = this
    pcSong.fill(b.P1)
    P['lc>songIN'](b.lc, songIN, 85)
    P['songIN>pmp'](songIN, u, 68)
    P['pcSong>pmp'](pcSong, v, 980)
    P['pip>pmp'](pip, echo, 36)
    for (let i = 0; i < 2; i++) {
      const drive =
        intention * clip(0.33 + u[i] + v[i] + echo[i]) * clip(0.4 + b.activity + 0.65 * b.environment.moving)
      pmp[i] += 0.32 * ((cut.pMP2 ? 0 : drive) - pmp[i])
    }
    P['pmp>pip'](pmp, u, 370)
    for (let i = 0; i < 2; i++) pip[i] += u[i]
    P['pip>dpr'](pip, u, 1300)
    P['pmp>dpr'](pmp, v, 805)
    for (let i = 0; i < dpr.length; i++) dpr[i] += 0.25 * ((cut.dPR1 ? 0 : tanh(u[i] + v[i])) - dpr[i])
    P['pip>tn'](pip, u, 180)
    P['pmp>tn'](pmp, v, 450)
    for (let i = 0; i < tn.length; i++) u[i] += v[i]
    P['dpr>tn'](dpr, v, 120)
    P['tn>tn'](tn, echo, 670)
    for (let i = 0; i < tn.length; i++) tn[i] += 0.23 * ((cut.TN1a ? 0 : tanh(u[i] + v[i] + echo[i])) - tn[i])
    P['pip>vpr'](pip, u, 12)
    P['pmp>vpr'](pmp, v, 12)
    for (let i = 0; i < vpr.length; i++) u[i] += v[i]
    P['dpr>vpr'](dpr, v, 17)
    P['vpr>vpr'](vpr, echo, 420)
    for (let i = 0; i < vpr.length; i++)
      vpr[i] += 0.34 * ((cut.vPR6 ? 0 : tanh(u[i] + v[i] + echo[i])) - vpr[i])
    P['tn>hg'](tn, u, 740)
    P['vpr>hg'](vpr, v, 470)
    P['dpr>hg'](dpr, echo, 285)
    for (let i = 0; i < hg.length; i++) hg[i] += 0.42 * ((cut.hg ? 0 : tanh(u[i] + v[i] + echo[i])) - hg[i])
    // Pulse selective recruitment is superimposed on a shared substrate.
    this.modulation += 0.35 * (clip(1.3 * mean(dpr) * (0.55 + mean(vpr))) - this.modulation)
    this.pressure +=
      0.1 * (clip(0.28 + 0.55 * b.activity + 0.44 * (1 - b.environment.moving) * b.goal) - this.pressure)
    // Which wing is recruited remains a lateralized gain hypothesis.
    const gate = logistic(9 * this.bias)
    this.left += 0.2 * (clip(0.45 * hg[0] + 0.38 * hg[2] + 0.45 * hg[4]) * gate - this.left)
    this.right += 0.2 * (clip(0.45 * hg[1] + 0.38 * hg[3] + 0.45 * hg[5]) * (1 - gate) - this.right)
  }
  vibration(dt, wbf) {
    const phase = 2 * Math.PI * dt * wbf
    const rate = 22 + 9 * mean(this.vpr)
    this.pulsePhase = (this.pulsePhase + phase * rate) % (2 * Math.PI)
    this.phase = (this.phase + phase * 232) % (2 * Math.PI)
    this.sinePhase = (this.sinePhase + phase * 146) % (2 * Math.PI)
    const envelope = exp(5.5 * (Math.cos(this.pulsePhase) - 1))
    return (
      this.pressure *
      ((1 - this.modulation) * Math.sin(this.sinePhase) +
        1.7 * this.modulation * envelope * Math.sin(this.phase))
    )
  }
}

// Air motion relative to each antenna. JO-E and JO-C cells have opposite
// displacement preferences. Infer central gains from the anatomical paths
// independently of the slower visual feedback.
const joSide = cell('jo').map((item) => item[2] - 1)
const joSign = cell('jo').map((item) => (item[1].startsWith('JO-E') ? 1 : -1))
const antSide = cell('ant').map((item) => item[2] - 1)
export class WindCircuit {
  constructor() {
    this.jo = vec('jo')
    this.windIN = vec('windIN')
    this.ant = vec('ant')
    this.mid = vec('windIN')
    this.motor = vec('ant')
    this.base = vec('vertical')
    this.central = vec('vertical')
    this.vertical = vec('vertical')
    this.bank = vec('bank')
    this.position = [0, 0]
    this.deflection = [0, 0]
    this.speed = 0
  }
  sample(signal, stroke, cut) {
    const { jo, windIN, ant, base, central, mid, motor } = this
    for (let k = 0; k < 2; k++) {
      const d = cut.JOwind ? 0 : tanh(signal[k] / 260)
      this.deflection[k] += 0.62 * (d - this.deflection[k])
    }
    for (let i = 0; i < jo.length; i++) jo[i] = max(0, joSign[i] * this.deflection[joSide[i]])
    P['jo>windIN'](jo, mid, 350)
    for (let i = 0; i < mid.length; i++) windIN[i] += 0.54 * (max(0, mid[i]) - windIN[i])
    P['jo>ant'](jo, ant, 58)
    P['windIN>ant'](windIN, motor, 33)
    const command = [0, 0]
    for (let i = 0; i < ant.length; i++) {
      ant[i] = cut.antennaMN ? 0 : max(0, tanh(ant[i] + motor[i]))
      command[antSide[i]] += ant[i]
    }
    for (let i = 0; i < 2; i++) this.position[i] += 0.19 * (0.12 * command[i] - this.position[i])
    P['jo>vertical'](jo, base, 400)
    P['windIN>vertical'](windIN, central, 390)
    P['windIN>bank'](windIN, this.bank, 490)
    for (let j = 0; j < 2; j++) this.vertical[j] = stroke * (base[j] + central[j])
    const level = max(0, mean(this.deflection))
    this.speed += 0.6 * (level - this.speed)
  }
}
