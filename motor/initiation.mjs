// Candidate exploration / takeoff pathway. All projections use unmodified
// contact counts. Hormonal drive, modulation and effective currents are
// hypotheses. There is no altitude, takeoff timer, target or scene input.
import db from './initiation.json' with { type: 'json' }
const { max, min, tanh, exp, abs } = Math
const { cells, groups } = db
const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length
const clip = (x) => max(0, min(1, x))
const smooth = (x, k = 11) => 1 / (1 + exp(-x * k))
import { projectors } from './subgraph.mjs'
const { P, vec, relax } = projectors(db)
const upperSlot = groups.upper.map((i) => groups.raise.indexOf(i))
const caudal = groups.upper.map((i) => cells[i][4] === 10112)
const lowerIndex = groups.legIN.map((i) => cells[i][1])
const paths = [
  ['lc', (b) => b.lc, 125, 350],
  ['lh', (b) => b.wings.lh, 42, 600],
  ['steer', (b) => b.compass.steer, 75, 185],
]
export class Initiation {
  constructor() {
    this.buf = {}
    for (const key of [
      'oct',
      'drive',
      'upper',
      'lower',
      'inhibit',
      'legIN',
      'jump',
      'lcIN',
      'lhIN',
      'steerIN',
      'tect',
      'restrict',
      'ifm',
      'steerMN',
    ]) {
      this[key] = vec(key)
      this.buf[key] = vec(key)
    }
    this.visual = this.odor = this.oa = this.evidence = this.habituation = 0
    this.ready = this.legSignal = this.wingSignal = this.output = this.persistence = 0
    this.driveMean = 0
    this.lift = new Float64Array(2)
    this.threshold = 0.73
    this.accumulation = 0.52
    this.noise = 1.13
    this.hunger = 0.39
    this.legGain = 0.58
    this.memory = 0
    this.frontalInhibition = 0
    this.raiseGain = 0.077
    this.caudalGain = 0.12
  }
  afferents(b, s, cut) {
    const f = b.wings,
      m = b.environment
    // Slow neuromodulatory tone plus movement and odour contrast. Noise
    // derives from the same continuously sampled fluctuations as exploration.
    const smell = clip(b.pn * 4)
    const change = abs(this.odor - smell)
    this.odor += 0.018 * (smell - this.odor)
    this.visual += 0.09 * (s.motion - this.visual)
    this.memory += 0.038 * (s.noise - this.memory)
    const correlated = this.noise * (0.6 * this.memory + 0.48 * m.arousal)
    const searching = this.hunger * b.hunger + 0.11 * b.akhr + 0.13 * b.activity + 0.12
    const taste = max(m.segment, b.gustatory, s.waterLips ? b.mouth.pump : 0)
    this.frontalInhibition = 0.33 * (cut.frontFlight ? 0 : (s.frontContrast ?? s.front))
    // Hypothesis. Short-term odor evidence persists in clean air and
    // biases the balance between local locomotion and exploratory launch.
    // The startle pathway is downstream and can still interrupt either.
    if (this.history && !s.historyUpdated) this.history.update(b.pn, 0.01, cut)
    const plume = this.history && !cut.odorHistory ? tanh(6 * this.history.on) * b.hunger : 0
    const local =
      1.25 * (s.recovery || 0) +
      1.35 * (b.searchMap?.charge ?? 0) +
      1.6 * taste +
      (cut.seekFlight ? 0 : 2.0 * ((m.janu ?? 0) + max(plume, s.waterLips ? b.food * b.pn : 0))) +
      0.9 * b.brake +
      0.56 * b.contact +
      0.56 * m.social +
      0.36 * s.near +
      this.frontalInhibition +
      0.13 * m.brake
    const excitation =
      searching +
      0.29 * this.visual +
      0.26 * min(1, 3.1 * change) +
      (s.waterLips ? 0 : 0.13 * clip(s.thirst)) +
      0.17 * max(m.hot, m.cool)
    const fatigue = 1.35 * this.habituation + 1.7 * f.arrest + 0.45 * s.stroke + 0.85 * b.alarm
    // Hypothesis based on diminished spontaneous flight in the cold.
    // Antennal cold and warm input compete on this branch only. The
    // looming escape circuit and the IFM temperature dependence are intact.
    const cold = cut.coldDrive ? 0 : 0.47 * max(0, m.cool - m.hot)
    const rate = excitation + correlated + this.accumulation * this.ready - local - fatigue - cold
    this.evidence += 0.15 * (rate - this.evidence)
    this.oa += 0.21 * ((cut.OA ? 0 : smooth(this.evidence - this.threshold, 17)) - this.oa)
    // Uniform modulation within the OA population is a working hypothesis.
    // A membrane response is read at each recipient before pooling.
    this.oct.fill(this.oa)
    const u = this.buf.drive.fill(0)
    P['oct>drive'](this.oct, u, 1 / 17)
    P['drive>drive'](this.drive, u, 1 / 1300)
    P['lal>drive'](m.lal, u, 1 / 230)
    P['halt>drive'](m.halt, u, 1 / 110)
    if (!cut.orientationIN) {
      P['steer>drive'](b.compass.steer, u, 1 / 200)
      for (const [k, get, g, h] of paths) {
        const key = k + 'IN',
          x = this[key],
          v = this.buf[key].fill(0)
        // The LC10a bank is exactly quiescent in an arena without
        // small visual targets. Its linear projection is then zero.
        const source = get(b)
        if (k === 'lc') {
          let j = 0
          while (j < source.length && source[j] === 0) j++
          if (j === source.length) {
            j = 0
            while (j < x.length && x[j] === 0) j++
            if (j === x.length) continue
          }
        }
        P[k + '>' + key](source, v, 1 / g)
        relax(x, v, 0.33)
        P[key + '>drive'](x, u, 1 / h)
      }
    }
    // Optional receptor assay attaches here. Ordinary trials leave it unset.
    this.maintenance?.add(u, f.unloaded)
    const off = cut.voluntary || cut.flight || cut.initiation
    relax(this.drive, u, 0.4, off, 0.18 + 0.4 * f.arrest + 0.23 * b.brake)
    this.driveMean = mean(this.drive)
    this.ready += 0.32 * ((off ? 0 : smooth(this.driveMean - 0.17, 30)) - this.ready)
    this.habituation += 0.009 * (clip(2.8 * this.driveMean + s.stroke) - this.habituation)
    m.evidence = this.evidence
    m.habituation = this.habituation
    m.tendency = this.driveMean
    m.salience = excitation - local
    m.appetitive = this.oa
  }
  update(b, s, cut) {
    const f = b.wings
    this.afferents(b, s, cut)
    const { buf, drive, upper, lower, legIN, inhibit } = this
    // Feed-forward inhibition and inter-segmental recurrence.
    P['drive>inhibit'](drive, buf.inhibit.fill(0), 1 / 500)
    this.terminal?.add('inhibit', f.long, buf.inhibit, cut)
    P['inhibit>inhibit'](inhibit, buf.inhibit, 1 / 65)
    relax(inhibit, buf.inhibit, 0.17, cut.AN05B006)
    P['drive>upper'](drive, buf.upper.fill(0), 1 / 230)
    P['inhibit>upper'](inhibit, buf.upper, 1 / 330)
    for (let i = 0; i < 4; i++) {
      const slot = upperSlot[i]
      const stopped = cut.raise || cut.AN19B001 || (caudal[i] ? cut.caudal : cut.rostral)
      const threshold = (caudal[i] ? this.caudalGain : 0.11) + f.arrest
      const target = stopped ? 0 : max(0, tanh((caudal[i] ? 1.35 : 1) * buf.upper[i] - threshold))
      upper[i] += (caudal[i] ? 0.31 : 0.56) * (target - upper[i])
      // Existing AN19B001 cells also receive the intact looming pathways.
      // Union of the two inputs, never a reset of the escape signal.
      f.raise[slot] += upper[i] * (1 - f.raise[slot])
    }
    P['drive>lower'](drive, buf.lower.fill(0), 1 / 470)
    this.terminal?.add('lower', f.long, buf.lower, cut)
    P['inhibit>lower'](inhibit, buf.lower, 1 / 230)
    relax(lower, buf.lower, 0.3, cut.AN18B001, 0.22 + f.arrest)
    const pre = buf.legIN.fill(0)
    P['drive>legIN'](drive, pre, 1 / 90)
    this.terminal?.add('legIN', f.long, pre, cut)
    P['legIN>legIN'](legIN, pre, 1 / 160)
    P['lower>legIN'](lower, pre, 1 / 43)
    P['inhibit>legIN'](inhibit, pre, 1 / 24)
    for (let i = 0; i < legIN.length; i++)
      legIN[i] += 0.44 * ((cut[lowerIndex[i]] ? 0 : max(0, tanh(pre[i] - 0.09))) - legIN[i])
    // Glutamate may be excitatory at this target (Cheong et al., Fig. 20).
    // Keep the inhibitory alternative as an intervention.
    const post = buf.jump.fill(0)
    P['legIN>jump'](legIN, post, (cut.inhibitoryTTM ? 1 : -1) / 122)
    P['drive>jump'](drive, post, 1 / 60)
    if (this.terminal?.shared) {
      this.terminal.integrate(post, cut)
      this.jump.set(f.jump)
    } else {
      relax(this.jump, post, 0.54, cut.TTMn || cut.flight || cut.legIN, 0.2)
      for (let i = 0; i < 2; i++) f.jump[i] = max(f.jump[i], this.legGain * this.jump[i])
    }
    // Separate early tp2/b2 recruitment from the sustained IFM drive.
    // These neurons already contribute to the shared steering pool.
    const muscle = buf.steerMN.fill(0)
    P['upper>steerMN'](upper, muscle, 1 / 225)
    relax(this.steerMN, muscle, 0.48, cut.steeringMN)
    for (let i = 0; i < 2; i++) {
      this.lift[i] = 0.55 * this.steerMN[12 + i] + 0.45 * this.steerMN[2 + i]
    }
    this.wingSignal = mean(upper)
    this.legSignal = mean(this.jump)
    this.output += 0.44 * (clip(1.95 * this.wingSignal) - this.output)
    this.persistence += 0.05 * (this.output - this.persistence)
    b.environment.initiation = this.output
    f.raised = this.wingSignal
    f.ltct = this
    return this.output
  }
}
