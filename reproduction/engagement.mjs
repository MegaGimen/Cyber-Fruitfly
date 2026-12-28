// MaleCNS DNa12 (aSP22) and all its two-edge VNC paths to terminal
// abdominal nerve MNs in neuromeres A7 to A10. These are candidates,
// not a muscle-specific reconstruction. Contact sign is estimated.
import graph from './male.json' with { type: 'json' }
import { clip, mean, vec } from '../motor/connect.mjs'
import { Brain, mix } from '../endocrine/brain.mjs'
const { max, exp, tanh } = Math
const vector = (k) => vec(graph.groups[k].length)
const project = {}
for (const [name, e] of Object.entries(graph.edges)) {
  const src = graph.groups[name.split('>')[0]]
  const contacts = Float64Array.from(e)
  for (let i = 0; i < contacts.length; i += 3) contacts[i + 2] *= graph.cells[src[contacts[i + 1]]][2]
  project[name] = (x, y) => {
    for (let i = 0; i < contacts.length; i += 3) y[contacts[i]] += contacts[i + 2] * x[contacts[i + 1]]
  }
}
// Slow drive from the existing P1-like population and a faster signal
// returned from the song network. Antagonistic and recurrent currents
// sum before rectification. The sigmoid and time constants are hypotheses.
export class Engagement {
  constructor() {
    for (const k of ['an', 'pc', 'engage', 'relay', 'motor']) this[k] = vector(k)
    this.buf = vec(max(this.relay.length, this.motor.length, this.an.length))
    this.crn = this.satiety = 0
    this.current = this.tap = this.lick = this.curl = this.pressure = this.unit = 0
  }
  report(pressure, cut, dt) {
    this.crn = mix(this.crn, cut.CRN ? 0 : pressure, 2, dt)
    // One continuous inhibitory signal from a genital sensory preparation.
    // No discrete increment or mating counter enters the nervous system.
    this.satiety = clip(this.satiety * exp(-dt / 86400) + (this.crn * dt) / 5400)
    return this.satiety
  }
  update(b, w, s, cut, dt) {
    const { an, pc, engage, relay, motor, buf } = this
    const ids = cut.bodyIds ? new Set(cut.bodyIds) : null
    const blocked = (pool,i) => ids?.has(graph.cells[graph.groups[pool][i]][0])
    buf.fill(0)
    for (const k of ['pmp', 'pip', 'tn', 'dpr', 'vpr']) project[k + '>an'](w[k], buf)
    for (let j = 0; j < an.length; j++) an[j] = blocked('an',j) ? 0 : mix(an[j], cut.songAN ? 0 : tanh(buf[j] / 29), 0.32, dt)
    buf.fill(0)
    if (this.p1Current) buf.set(this.p1Current)
    else {
      pc.fill(cut.pc16 ? 0 : b.P1)
      project['pc>engage'](pc, buf)
    }
    project['an>engage'](an, buf)
    project['engage>engage'](engage, buf)
    // Effective local sensory facilitation. No coordinates, object identity,
    // opportunity to mate or inferred receptivity can enter this population.
    const tactile = clip(s.touch)
    for (let i = 0; i < 2; i++) {
      const raw = buf[i] / 620 + 0.62 * tactile - 0.77 * b.alarm - 0.98 * b.release - 1.35 * b.pressure
      const current = cut.aSP22 ? 0 : clip(tanh(2 * (raw - 0.35)))
      engage[i] = blocked('engage',i) ? 0 : mix(engage[i], current, 0.089, dt)
    }
    this.current = mean(engage)
    buf.fill(0)
    project['engage>relay'](engage, buf)
    for (let k = 0; k < relay.length; k++)
      relay[k] = blocked('relay',k) ? 0 : mix(relay[k], cut.terminalIN ? 0 : tanh(buf[k] / 10), 0.026, dt)
    buf.fill(0)
    project['relay>motor'](relay, buf)
    project['engage>motor'](engage, buf)
    for (let k = 0; k < motor.length; k++)
      motor[k] = blocked('motor',k) ? 0 : mix(motor[k], cut.abdominalMN ? 0 : max(0, tanh(buf[k] / 20)), 0.024, dt)
    this.unit = mean(motor)
    this.tap = mix(this.tap, clip((this.current - 0.12) * 3), 0.07, dt)
    this.lick = mix(this.lick, clip((this.current - 0.27) * 2.6) * tactile, 0.088, dt)
    this.curl = mix(this.curl, clip((this.unit - 0.264) / 0.106) * clip(tactile * 1.8), 0.062, dt)
    // Genital bristle feedback through a Piezo-dependent sensor continues
    // to recruit the local motor pool as long as pressure is present.
    this.pressure = mix(this.pressure, cut.genitalPiezo ? 0 : clip(s.pressure * 1.8), 0.022, dt)
    return clip(this.curl + this.pressure) * (1 - b.release)
  }
}
// Song and nearby additional sensory cues promote pausing independently
// of opening the vaginal plates. This is a functional Abd-B preparation;
// no identity assignment to a specific female connectome cell.
export class ReceptiveBrain extends Brain {
  constructor(existing) {
    super('F')
    Object.assign(this, existing)
    this.AbdB = 0
  }
  pauseInput(cut, dt = 0.01) {
    // Insert the female outputs before the native halt, flight and
    // leg circuits receive them. The plate muscles sample the same activity.
    if (this.banc) {
      this.sag = mean(this.banc.sag)
      this.spr = this.banc.receptor
      this.oviIN = mean(this.banc.oviIN)
      this.ovi = this.banc.bend
      this.vpo = mean(this.banc.vpo)
      this.eggSignal = this.banc.urge
    }
    super.pauseInput(cut, dt)
    const induction =
      clip(this.sound * 4.6) * clip(this.retina * 2.4 + this.contact * 1.3) * clip(1 - this.spr)
    this.AbdB = mix(this.AbdB, cut.AbdB ? 0 : induction, 0.22, dt)
    this.halt = clip(this.halt + 0.38 * this.AbdB)
  }
}

// The PPM1/2 signal is independent of the dopamine signal in the cord.
// The former modulates LC16 responses to visual transients; it does not
// suppress the parallel giant-fiber and bristle reflexes.
export class CourtshipFilter {
  constructor() {
    for (const key of ['ppm', 'lc16', 'pmpd', 'lcRelay', 'pcAll']) this[key] = vector(key)
    this.terminals = vector('lc16')
    this.recurrence = vector('ppm')
    this.inhibition = this.progress = this.lobe = this.serotonin = this.drive = 0
  }
  step(brain, feedback, s, cut, dt = 0.01) {
    const { ppm, lc16, pmpd, lcRelay, pcAll, terminals, recurrence } = this
    const active = clip(feedback.curl + feedback.lick * 0.45 + feedback.pressure)
    this.progress = mix(this.progress, clip(0.24 * brain.P1 * brain.pip + 0.89 * active), 1.8, dt)
    if (this.pcSource) {
      for (let k=0;k<pcAll.length;k++) pcAll[k]=this.pcSource[this.pcIndices[k]]
    } else pcAll.fill(brain.P1)
    project['pcAll>ppm'](pcAll, recurrence.fill(0))
    project['an>ppm'](feedback.an, recurrence)
    for (let k = 0; k < ppm.length; k++) {
      ppm[k] = cut.PPM12 ? 0 : clip(this.progress + 0.12 * recurrence[k] + (this.sensory?.[k]??0))
    }
    // Treat the measured 16 contacts as sites of release. Dop2R sign
    // comes from recordings. Diffusion to neighboring terminals is an
    // explicit hypothesis, with a sparse-only control.
    terminals.fill(0)
    const links = graph.edges['ppm>lc16']
    for (let i = 0; i < links.length; i += 3) terminals[links[i]] += ppm[links[i + 1]] * links[i + 2]
    const total = (mean(terminals) * terminals.length) / 16
    const nearby = cut.noDiffusion ? 0 : total
    const intensity = cut.blind || cut.LC16 ? 0 : clip(s.expansion)
    for (let j = 0; j < lc16.length; j++) {
      const receptor = cut.Dop2R ? 0 : nearby + 0.35 * terminals[j]
      lc16[j] = mix(lc16[j], intensity / (1 + 8 * receptor), 0.031, dt)
    }
    this.lobe = mean(lc16)
    project['lc16>lcRelay'](lc16, lcRelay.fill(0))
    for (let i = 0; i < lcRelay.length; i++) lcRelay[i] = cut.shadowRelay ? 0 : tanh(lcRelay[i] / 52)
    project['lcRelay>pmpd'](lcRelay, pmpd.fill(0))
    for (let i = 0; i < pmpd.length; i++) pmpd[i] = cut.PMPD ? 0 : max(0, tanh(pmpd[i] / 7))
    this.serotonin = mix(this.serotonin, mean(pmpd), 0.15, dt)
    project['pmpd>pcAll'](pmpd, pcAll.fill(0))
    this.drive = mix(this.drive, (mean(pcAll) * pcAll.length) / 16, 0.12, dt)
    this.inhibition = cut.HTR ? 0 : clip(this.drive)
    brain.P1 *= exp((-dt * this.inhibition) / 0.042)
    // The pIP10 effect is functional. There is no direct chemical
    // PMPD01 -> pIP10 edge in the male subset used here.
    if (!cut.HTR && !cut.HTpip) brain.pip *= exp((-dt * this.serotonin) / 0.03)
  }
}
