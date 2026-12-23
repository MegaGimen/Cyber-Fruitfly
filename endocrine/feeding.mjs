// Sugar ingestion. The feeding pump and endocrine cells occupy separate
// specimens. Chemical transmission between the two is by body variables only.
import { reserves, assimilate } from './reserves.mjs'
import { mealNL, pumpVolume, internalState } from './hydration.mjs'
import g from './feeding.json' with { type: 'json' }
import { clip, mean, vec, positive } from '../motor/connect.mjs'
const { tanh, exp, min, max } = Math
const dt = 0.01
const relax = (v, x, t) => v + (x - v) * -Math.expm1(-dt / t)
// The fastest motor relaxation is 16 ms. Resolve the pressure feedback
// and transfers on the same 0.5 ms grid as the articulated body.
const oralSteps=20
const oralDt=dt/oralSteps
const oralRelax=(v,x,t)=>v+(x-v)*-Math.expm1(-oralDt/t)
const sigmoid = (x, centre, width) => 0.5 + 0.5 * tanh((x - centre) / width)
const dot = (row, x) => {
  let y = 0
  for (let i = 0; i < row.length; i++) y += row[i] * x[i]
  return y
}
const counts = g.contacts,
  weights = g.signed
const capacity = 0.077
const channels = ['stn4', 'stn6', 'in1', 'cem', 'mn10', 'mn11', 'mn12', 'pharynx']
export class Feeding {
  constructor() {
    for (const key of channels) this[key] = vec(g.female[key].length)
    this.old6 = vec(this.stn6.length)
    this.oldIn1 = vec(this.in1.length)
    this.cem.fill(0.84)
    this.mdC = 0
    this.fill = 0
    this.swallow = 0
    this.valve = 0
    this.recovery = 0
    this.lumen = 0
    this.entry = 0.16
  }
  update(s,extension,cut) {
    this.batch=s.waterLips ? {oral:s.oral,extension,cut} : null
    this.advance(s,extension,cut,this.batch ? oralRelax : relax)
  }
  advance(s, extension, cut, relax) {
    const oral = s.oral
    // Optional pharyngeal inputs are expressed in fractions of the
    // recipient's complete synaptic input. No material flows here.
    const wet = this.aqueous?.sample(cut)
    // The pharynx responds to contact and distension, even if the
    // rostrum is still extended by persistent sweetness at the feet.
    const dilation = oral ? extension * oral.gate : extension
    const distend = s.bolus || 0
    const sugar = s.ingestedSugar || 0
    // Cibarial mechanoreceptors sense filling. The StN set-4 sensory class
    // contacts the pump MNs, but its identity as md-C has not been established.
    this.mdC = relax(this.mdC, cut.mdC ? 0 : sigmoid(distend, 0.66, 0.088), 0.016)
    this.lumen = relax(this.lumen, clip(sugar), 0.042)
    this.pharynx.fill(distend * (s.tasteBolus || 0))
    const { stn6, stn4, in1, cem, mn10, mn11, mn12, old6, oldIn1 } = this
    old6.set(stn6)
    oldIn1.set(in1)
    stn4.fill(cut.stn4 ? 0 : this.mdC)
    for (let i = 0; i < stn6.length; i++) {
      const dep =
        this.lumen + 0.002 * dot(counts['stn6>stn6'][i], old6) - 0.009 * dot(counts['in1>stn6'][i], oldIn1)
      stn6[i] = cut.Gr43a ? 0 : relax(stn6[i], max(0, tanh(1.9 * dep)), 0.033)
    }
    for (let i = 0; i < in1.length; i++) {
      const dep =
        dot(counts['stn6>in1'][i], stn6) +
        dot(counts['pharynx>in1'][i], this.pharynx) -
        dot(counts['in1>in1'][i], oldIn1)
      in1[i] = cut.IN1 ? 0 : relax(in1[i], positive(tanh(dep / 36 + (wet?.[i] ?? 0))), 0.056)
    }
    for (let i = 0; i < cem.length; i++) {
      // IN1 glutamatergic inhibition has functional support. The weak
      // parallel afferent term is a hypothesis (sign is not known).
      const dep = 0.84 + 0.0012 * dot(counts['stn6>cem'][i], stn6) - 0.0057 * dot(counts['in1>cem'][i], in1)
      cem[i] = cut.CEM ? 0 : relax(cem[i], clip(dep + (wet?.[in1.length+i] ?? 0)), 0.047)
    }
    this.entry = 1 - mean(cem)
    // Delayed pressure feedback, not a timer. MN12 dilates, MN11 empties.
    // Pump gains, recovery and valve direction are phenomenological.
    for (let i = 0; i < mn10.length; i++) {
      const dep = dilation + 0.01 * dot(counts['stn4>mn10'][i], stn4) + .12*(oral?.inlet??0)
      mn10[i] = cut.MN10 ? 0 : relax(mn10[i], clip(dep), 0.016)
    }
    this.valve = mean(mn10)
    for (let i = 0; i < mn11.length; i++) {
      const afferent = dot(counts['stn4>mn11'][i], stn4) / 175 + 0.32 * this.mdC
      // Retraction compresses residual fluid; without stretch drive MN11
      // still receives slow pressure-dependent excitation from a full bolus.
      const residual = clip(35 * distend) * clip(1 - 4 * dilation)
      const dep = sigmoid(
        0.64 * distend + residual + afferent + 0.95 * this.swallow - 1.58 * this.recovery + .19*(oral?.compression??0),
        0.61,
        0.069,
      )
      mn11[i] = cut.MN11 ? 0 : relax(mn11[i], dep, 0.016)
    }
    this.swallow = mean(mn11)
    this.recovery = relax(this.recovery, this.swallow, 0.065)
    for (let i = 0; i < mn12.length; i++) {
      const dep =
        dilation + 0.0015 * dot(counts['stn4>mn12'][i], stn4) - 1.8 * this.swallow - 1.7 * this.recovery + .12*(oral?.dilation??0)
      mn12[i] = cut.MN12 ? 0 : relax(mn12[i], clip(dep), 0.013)
    }
    this.fill = mean(mn12)
  }
  write(u) {
    u.pharynx = this.valve
    u.suction = this.fill
    u.swallow = this.swallow
    u.duct = this.entry
  }
}
export function gut() {
  return {
    volume: 0, waterNL: 0, pureNL: 0,
    nutrient: 0,
    protein: 0,
    taste: 0,
    foregut: 0,
    crop: 0,
    stored: 0,
    sips: 0,
    compressing: false,
  }
}
export function oralSenses(a, s) {
  const q = a.digest
  s.bolus = q.volume / (a.thermal?.fluid ? pumpVolume : capacity)
  s.ingestedSugar = clip(q.foregut / 0.032)
  s.tasteBolus = q.volume > 1e-9 ? q.taste / q.volume : 0
}
export function ingest(a,f){
  const pump=a.brain?.feeding
  const batch=pump?.batch
  if(!batch||!a.thermal?.fluid)return transfer(a,f,dt)
  pump.batch=null
  const u={...a.command}
  let volume=0
  for(let i=0;i<oralSteps;i++){
    if(i){
      oralSenses(a,batch)
      pump.advance(batch,batch.extension,batch.cut,oralRelax)
      pump.write(u)
    }
    volume+=transfer(a,f,oralDt,u)
  }
  a.intake=volume/dt
}
function transfer(a, f, dt, u=a.command) {
  const q = a.digest
  const fluid = a.thermal?.fluid
  const chamber = fluid ? pumpVolume : capacity
  const scale = chamber / capacity
  // Mechanical hysteresis. Close the inlet while compressing and the
  // outlet while filling. A sustained contraction cannot drain the source.
  const compression = (u.swallow || 0) > .4 || (q.compressing && (u.swallow || 0) >= .2)
  // First transfer into the mouth. This is not yet stored food or energy.
  if (f && !(fluid && compression)) {
    // The valve and compressor must overcome passive muscle tension.
    const aperture = clip(1.4 * (u.hinge || 0) * ((u.labL || 0) + (u.labR || 0)) * 0.5)
    const draw = max(
      0,
      min(
        f.amount,
        chamber - q.volume,
        fluid ? Infinity : 1 - a.e - q.nutrient,
        (fluid ? 374 / mealNL : 1) - q.crop - q.volume,
        dt * 1.25 * scale * aperture * positive((u.suction || 0) - 0.035) * positive((u.pharynx || 0) - 0.035),
      ),
    )
    f.amount -= draw
    q.volume += draw
    if (fluid) {
      q.waterNL += draw * mealNL * (f.waterFraction ?? 1)
      if (f.pure) q.pureNL += draw * mealNL
    }
    q.nutrient += draw * f.nutrition
    q.protein += draw * f.protein
    q.taste += draw * f.sweetness
  }
  // Delayed swallowing can finish after losing contact with the patch.
  const volume = fluid && !compression ? 0 : min(q.volume, dt * 2.1 * scale * positive((u.swallow || 0) - 0.025) * (0.17 + 0.83 * (u.duct || 0)))
  a.intake = volume / dt
  if (volume > 0) {
    const fraction = volume / q.volume
    const nutrient = q.nutrient * fraction,
      protein = q.protein * fraction,
      tasted = q.taste * fraction
    const reserve = nutrient * (a.thermal ? .042 : 1)
    if (!fluid) a.e += reserve
    else {
      const r=reserves(a)
      r.proteinIn+=protein
      r.proteinGut+=protein
      fluid.ingestedEnergy += reserve
      const nl = q.waterNL * fraction
      fluid.swallowed += nl
      fluid.gut += nl
      q.pureSwallow = q.pureNL > 0
      fluid.pure += q.pureNL * fraction
      q.waterNL *= 1 - fraction
      q.pureNL *= 1 - fraction
    }
    a.foodIntake += volume
    a.gut += nutrient
    if(!fluid) a.protein += protein
    q.volume -= volume
    q.nutrient -= nutrient
    q.protein -= protein
    q.taste *= 1 - fraction
    // Oral and enteric sweetness can be separated from caloric reward.
    q.foregut += tasted
    q.crop += volume
    q.stored += reserve
  }
  // Count only compression onsets that actually transfer a bolus.
  if (!q.compressing && u.swallow > 0.4 && volume > 0) {
    q.sips++
    q.compressing = true
  }
  if (u.swallow < 0.2) q.compressing = false
  return volume
}
export class Endocrine {
  constructor(e) {
    for (const k of ['prw', 'prwIn', 'isn', 'ipc']) this[k] = vec(g.male[k].length)
    this.glucose = clip((e - 0.36) * 2.2)
    this.insulin = this.glucose
    this.ipc.fill(this.glucose)
    this.prw.fill(this.glucose)
    this.prwIn[0] = clip((0.77 - e) * 2.4)
    this.tdc = clip((e - 0.35) * 2.3)
  }
  secrete(a, cut, dt=.01) {
    // Arbitrary duration only for the long-run, coarse solver. The
    // observation chamber continues to integrate every 10 ms.
    const relax=(v,x,t)=>v+(x-v)*-Math.expm1(-dt/t)
    const h = a.h,
      q = a.digest
    const release = a.thermal?139/a.thermal.tempo:.51
    const absorbed = q.stored * (1 - exp(-dt / release))
    q.stored -= absorbed
    const fluid = a.thermal?.fluid
    if (fluid) {
      assimilate(a,absorbed,1-exp(-dt/release),dt)
      a.protein=a.reserves.proteinGut
    }
    q.crop *= exp(-dt / release)
    q.foregut *= exp(-dt / 0.14)
    a.gut *= exp(-dt / 1.3)
    if (!fluid) a.protein *= exp(-dt / 3)
    // Legacy E includes unabsorbed reserve. Hydration trials keep it separate.
    const available = fluid ? .8*a.e+.2*clip(a.reserves.sugar/.05) : a.e - q.stored + (a.thermal?.28*clip(q.stored/.02):0)
    this.glucose = relax(this.glucose, clip((available - 0.36) * 2.2 + (0.85 * absorbed) / dt), 0.12)
    const akh = clip((0.77 - available) * 2.4 - (1.05 * absorbed) / dt + 0.13 * a.protein)
    h.akh = relax(h.akh, cut.AKH ? 0 : akh, 0.31)
    // ISN -> BiT candidate (PRW004 / CB4203) -> inhibitory IPC input.
    // A tonic glucose-dependent input to PRW075 is a testable assumption.
    this.isn.fill(a.thermal?.fluid ? internalState(a.thermal,h.akh,cut).isn : cut.ISN ? 0 : clip(h.akh))
    // Measured net inhibition overrides transmitter sign in the hydration study.
    // Keep the historical projection for published 0.4 controls.
    const isnCurrent = cut.isnBiT ? 0 : dot(weights['isn>prwIn'][0], this.isn) / 442
    const drive =
      (a.thermal?.fluid ? 1 - isnCurrent : isnCurrent) + (0.2 * dot(weights['prw>prwIn'][0], this.prw)) / 346
    this.prwIn[0] = cut.BiT ? 0 : relax(this.prwIn[0], clip(drive), 0.072)
    for (let i = 0; i < this.prw.length; i++) {
      const u = 0.23 + 0.78 * this.glucose + dot(weights['prwIn>prw'][i], this.prwIn) / 350
      this.prw[i] = cut.PRW075 ? 0 : relax(this.prw[i], clip(u), 0.11)
    }
    for (let i = 0; i < this.ipc.length; i++) {
      const current = dot(weights['prw>ipc'][i], this.prw) + dot(weights['prwIn>ipc'][i], this.prwIn) * 0.68
      const gated = clip(current / 134 + 0.15 * this.glucose)
      this.ipc[i] = cut.IPC ? 0 : relax(this.ipc[i], gated, 0.16)
    }
    this.insulin = relax(this.insulin, mean(this.ipc), 0.13)
    h.insulin = this.insulin
    // Tyramine in fed-relative units. The experimentally reported ~30% drop
    // constrains endpoints only. Receptor input uses the dynamic range.
    this.tdc = relax(this.tdc, clip((available - 0.35) * 2.3 + (0.66 * absorbed) / dt), 0.18)
    h.tyramine = relax(h.tyramine, cut.Tdc2 ? 0 : this.tdc, 0.16)
    h.dh31 = relax(h.dh31, clip(a.protein * 2), fluid ? 120 : 0.2)
    h.sp *= exp(-dt / (a.thermal?86400:16))
    h.satiety *= exp(-dt / (a.thermal?1800:12))
    h.load = relax(h.load, a.fertile * clip((a.e - 0.12) * 4), a.thermal?3600:.36)
  }
}
