// Surface and reproductive-tract quantities are distinct. They change only
// through age, physical contact, transport and loss, never through neural labels.
import profile from './chemical_profile.json' with { type: 'json' }
const { min, max, exp, log } = Math
const { sevenRef, cvaRef, female, body, organ } = profile
const hour = 3600
const ramp = (x) => min(1, max(0, x))
const meanContact = 20 * 60
const loss7 = log((female.seven[1] - female.seven[0]) / (female.seven[2] - female.seven[0])) / (5 * hour)
export class Cuticle {
  constructor(a, initial) {
    this.endogenous7 = a.sex === 'M' ? sevenRef : female.seven[0]
    this.endogenousHD = a.sex === 'M' ? 0 : female.hd[0]
    this.cvaSurface = initial.surfaceCVA ?? (a.sex === 'M' ? cvaRef : 0)
    this.levels = { tricosene: initial.tricosene, hd: initial.hd, cva: initial.cva }
    this.palmitoleic = initial.palmitoleic ?? 1
    this.sent = this.imported = this.deposited = this.lost = 0
    this.assimilated = this.post = 0
    this.refresh(a, 0)
  }
  refresh(a, dt) {
    // Arienti et al. age range. Linear interpolation is an
    // assumption between developmental landmarks, not a hormone threshold.
    const age = a.age / hour
    const mature7 = ramp((age - 12) / (96 - 12))
    const matureHD = ramp((age - 24) / (96 - 24))
    const r = a.reproductive?.tract
    const fluid = r?.received ?? 0
    const loss = (r?.lost ?? 0) / max(1, (r?.free ?? 0) + (r?.lost ?? 0))
    // Chemical material in a tract is not itself an airborne stimulus.
    // Model a fraction lost with the existing continuous excess-sperm outflow.
    this.tractNg = fluid * (organ[0] + loss * (organ[1] - organ[0]))
    this.outsideNg = fluid * (body[0] + loss * (body[1] - body[0]))
    this.effluxNg = fluid * loss * (organ[0] + body[0] - organ[1] - body[1])
    this.assimilated = fluid
    this.post += dt * Number(fluid > 0)
    const delivered = this.imported * -Math.expm1(-dt * loss7)
    this.lost += delivered
    this.imported -= delivered
    this.sevenNg = max(0, mature7 * this.endogenous7 - this.sent) + this.imported
    // Measurements at recent and time-matched postmating, with ejection
    // estimated continuously. Keep the unmatched profiles as controls.
    const matched = ramp((this.post / hour - 1) / 5)
    const hd = female.hd[1] + matched * (female.hd[2] - female.hd[1]) + loss * (female.hd[3] - female.hd[2])
    this.hdNg = matureHD * this.endogenousHD * (1 + ramp(fluid) * (hd / female.hd[0] - 1))
    this.tricosene = this.levels.tricosene ?? this.sevenNg / sevenRef
    this.hd = this.levels.hd ?? this.hdNg / female.hd[0]
    this.cva = this.levels.cva ?? (this.cvaSurface + this.outsideNg) / cvaRef
  }
}
export function transfer7(a, b, contact, dt) {
  // Hydrocarbons transfer by rubbing. No semen or genital motor activity
  // is required for this flux once the two contacting surfaces are apposed.
  const available = min(a.sevenNg, sevenRef * a.tricosene)
  const dose = min(available, ((female.seven[1] - female.seven[0]) * ramp(contact) * dt) / meanContact)
  a.sent += dose
  a.sevenNg -= dose
  b.imported += dose
  b.deposited += dose
  b.sevenNg += dose
  return dose
}
export function checkCuticle(c) {
  return Math.max(
    Math.abs(c.deposited - c.lost - c.imported),
    Math.abs(c.assimilated * (body[0] + organ[0]) - c.tractNg - c.outsideNg - c.effluxNg),
  )
}
