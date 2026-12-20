// Adult reproductive tract. Time is in seconds. Neither a partnership
// label nor a behavioral schedule can move material through this module.
import { spend } from '../endocrine/reserves.mjs'
const { min, max, exp, expm1, floor, abs } = Math
const clip = (x) => max(0, min(1, x))
const relax = (a, b, dt, tau) => a + (b - a) * -expm1(-dt / tau)
export const parameters = Object.freeze({
  // Approximate upper transfer and storage in stock flies.
  sperm: 4000,
  storage: 1000,
  // One normalized dose of co-transferred fluid per initial male.
  seminal: 1,
  // Stage 2 to 14. The first 20 days of one study had 378.2 eggs per
  // virgin and 793.3 per early-mated female, not universal constants.
  development: 86 * 3600,
  virgin: 378.2 / 20,
  mated: 793.3 / 20,
  uterusFraction: 0.429,
  // The embryo oxidizes about 10 mJ. Charge at least that convertible
  // energy on completion of each new oocyte, not at deposition.
  eggEnergy: 0.01 / 4.1,
  eggProtein: 0.045,
})
const P = parameters
export class SeminalStore {
  constructor({ sperm = P.sperm, fluid = P.seminal } = {}) {
    this.initialSperm = this.sperm = sperm
    this.initialFluid = this.fluid = fluid
    this.ejected = this.released = 0
    this.residual = 0
    this.outlet = 0
  }
  // Anatomical alignment, paired pressure and muscle contraction all
  // remain necessary. Closure stops transfer even if the peptide persists.
  move(other, seal, contraction, dt, cut = {}) {
    this.outlet = relax(this.outlet, cut.duct ? 0 : clip((contraction - 0.55) / 0.23), dt, 1.6)
    const step = (clip(seal) * this.outlet * dt) / 110
    this.residual = min(this.sperm, this.residual + this.initialSperm * step)
    const n = min(this.sperm, floor(this.residual))
    this.residual -= n
    const dose = min(this.fluid, this.initialFluid * step)
    this.sperm -= n
    this.fluid -= dose
    this.ejected += n
    this.released += dose
    other.receive(n, dose, cut)
    return n
  }
}
export class Ovaries {
  constructor({ ripe = 0, developing = [], reserveProtein = 0 } = {}) {
    if (!Number.isInteger(ripe) || ripe < 0 || developing.some((u) => u < 0 || u >= 1))
      throw RangeError('invalid oocytes')
    this.initial = ripe
    this.ripe = ripe
    this.clock = 0
    this.queue = developing.map((p) => (1 - p) * P.development).sort((a, b) => a - b)
    this.protein = reserveProtein
    this.initiation = this.matured = this.provisioned = 0
    this.ovulated = 0
    this.ovulation = 0
    this.uterus = null
    this.expulsion = this.tension = this.Lgr3 = this.OA = 0
    this.peptide = this.ovulin = this.bound = this.received = 0
    this.spermReceived = this.free = this.stored = this.lost = this.used = 0
    this.fraction = this.excess = 0
    this.eggs = []
  }
  receive(count, dose, cut) {
    this.free += count
    this.spermReceived += count
    this.received += dose
    if (!cut.SP) this.peptide += dose
    if (!cut.ovulin) this.ovulin += dose
  }
  mobility(dt, cut) {
    // Lumped seminal receptacle + paired spermathecae. A continuous
    // transport current carries integer sperm, retaining sub-unit flux.
    const fill = cut.storage ? 0 : clip(this.received / 0.2)
    const collect = min(this.free, (P.storage - this.stored) * -expm1((-dt * fill) / 900))
    this.fraction += collect
    const n = min(this.free, P.storage - this.stored, floor(this.fraction))
    this.fraction -= n
    this.free -= n
    this.stored += n
    // Loss of excess cells is an efflux approximation, not a claim
    // that the true ejection motor program is exponential.
    this.excess += this.free * -expm1(-dt / 7200)
    const out = min(this.free, floor(this.excess))
    this.excess -= out
    this.lost += out
    this.free -= out
    const bind = min(this.peptide, this.peptide * clip(this.stored / P.storage) * -expm1(-dt / 7200))
    this.peptide -= bind
    this.bound += bind
    this.bound *= exp(-dt / (5 * 86400))
    this.peptide *= exp(-dt / 86400)
    this.ovulin *= exp(-dt / 14400)
  }
  grow(a, dt, cut) {
    const nutrient = max(0, this.protein + (a.reserves?.amino ?? 0) - P.eggProtein * this.matured)
    const support = clip((a.e - 0.12) / 0.26) * clip(nutrient / P.eggProtein)
    this.clock += cut.maturation ? 0 : dt * support
    this.initiation += (support * dt * P.mated) / 86400
    while (this.initiation >= 1) {
      this.initiation--
      this.queue.push(this.clock + P.development)
    }
    while (!cut.maturation && this.queue.length && this.queue[0] <= this.clock && this.ripe < 32) {
      if (
        a.e < P.eggEnergy ||
        this.protein + (a.reserves?.amino ?? 0) - P.eggProtein * this.matured < P.eggProtein
      )
        break
      spend(a, P.eggEnergy, dt, true)
      this.provisioned += P.eggEnergy
      this.matured++
      this.ripe++
      this.queue.shift()
    }
  }
  advance(a, dt, cut = {}) {
    this.mobility(dt, cut)
    this.grow(a, dt, cut)
    a.h.sp = clip(this.peptide + this.bound)
    // Functional role of follicle-derived Dilp8 and of ovulin/OA.
    // No direct synapse is claimed from a circulating protein.
    const dilp = cut.Dilp8 ? 0 : clip(this.ripe)
    this.Lgr3 = relax(this.Lgr3, cut.Lgr3 ? 0 : dilp, dt, 45)
    const receptor = cut.SPR ? 0 : a.h.sp ** 3 / (0.26 ** 3 + a.h.sp ** 3)
    this.OA = relax(this.OA, cut.tractOA ? 0 : clip(0.67 * this.ovulin + 0.86 * receptor), dt, 4700)
    const virgin = 86400 / P.virgin
    const mated = 86400 / P.mated
    const transit = mated * P.uterusFraction
    const dep = this.Lgr3 / (virgin - transit) + (1 / (mated - transit) - 1 / (virgin - transit)) * this.OA
    if (!this.uterus && this.ripe > 0 && !cut.ovulation) {
      this.ovulation += dt * dep
      if (this.ovulation >= 1) {
        this.ovulation -= 1
        this.ripe--
        this.ovulated++
        this.uterus = { ovulatedAt: a.life, age: 0, fertilized: false, spermUsed: 0 }
      }
    }
    if (this.uterus) {
      const egg = this.uterus
      egg.age += dt
      // One opportunity as the egg passes the openings of the storage organs.
      if (!egg.passed && egg.age >= 0.12 * transit) {
        egg.passed = true
        if (this.stored > 0 && !cut.fertilization && !cut.releaseSperm) {
          this.used++
          this.stored--
          egg.fertilized = true
          egg.spermUsed = 1
          egg.fertilizedAt = a.life
        }
      }
      this.tension = clip(egg.age / transit)
    } else this.tension = 0
    a.h.load = this.tension
  }
  deposit(a, substrate, signal, dt, cut = {}) {
    // The ovipositor must actually deform contacted material. It is
    // possible to ovulate and retain a fertilized or unfertilized egg.
    const u = this.uterus
    const ready = u ? clip((this.tension - 0.9) * 10) : 0
    const motor = cut.abdomen ? 0 : clip((signal - 0.32) / 0.52)
    const effort = ready * clip(substrate?.compliance ?? 0) * motor
    this.expulsion = relax(this.expulsion, effort, dt, effort ? 0.62 : 0.2)
    if (!u || !substrate || effort < 0.3 || this.expulsion < 0.65) return null
    const egg = { ...u, depositedAt: a.life, site: substrate.index, x: substrate.x, y: substrate.y, signal }
    this.eggs.push(egg)
    this.uterus = null
    this.tension = this.expulsion = 0
    a.h.load = 0
    return egg
  }
  check() {
    if (this.spermReceived !== this.free + this.stored + this.lost + this.used) throw Error('sperm imbalance')
    if (this.ripe + this.ovulated !== this.initial + this.matured) throw Error('oocyte imbalance')
    if (this.ovulated !== this.eggs.length + Number(!!this.uterus)) throw Error('uterus imbalance')
    if (this.stored < 0 || this.free < 0 || this.stored > P.storage) throw Error('storage bounds')
    if (abs(this.provisioned - P.eggEnergy * this.matured) > 1e-10) throw Error('provisioning imbalance')
  }
}
