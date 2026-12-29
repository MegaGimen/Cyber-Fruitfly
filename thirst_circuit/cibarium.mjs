// Cibarial liquid transport. The chamber has a geometric scale; the
// swept volume follows from valve/pressure dynamics and may be smaller.
// The neural and muscle solver is shared with the frozen legacy preparation.
// The two fitted quantities come only from an independent capillary assay.
import {newTract, split, sample, deposit} from './foregut.mjs'
import {hydraulicLimit} from './crop_pressure.mjs'
import fit from './cibarium.json' with { type: 'json' }
import { ingest, oralSenses } from '../endocrine/feeding.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
import { reserves } from '../endocrine/reserves.mjs'
import { temperatureAt } from '../observe/world/weather.mjs'
const {min,max,expm1,exp,log}=Math
const clip=x=>min(1,max(0,x))
const positive=x=>max(0,x)
const delta=0.0005
const relax=(v,x,t)=>v+(x-v)*-expm1(-delta/t)
export const chamberNL=fit.fitted.effectiveNL
export const conductance=fit.fitted.scale
// Dynamic viscosity in mPa s, 10..40 C every 5 C, water and mass fractions
// 0.20, 0.30, 0.40. Swindells et al. NBS Circular 440 supplement, Table 1.
// The water density assumption is the same as in habitat's fluid ledger.
const fractions=[0,.20,.30,.40]
const viscosity=[
  [1.306,1.138,1.002,.890,.797,.719,.653],
  [2.642,2.254,1.945,1.695,1.493,1.325,1.184],
  [4.487,3.757,3.187,2.735,2.373,2.078,1.833],
  [9.166,7.463,6.167,5.164,4.375,3.747,3.241],
].map(row=>row.map(log))
export function massFraction(waterFraction){
  // The existing sucrose preparation uses a partial specific volume of
  // 0.62 mL/g. Recover mass without reading a food or sweetness label.
  const water=clip(waterFraction)
  const solute=(1-water)/.62
  return solute/(water+solute)
}
export function liquidViscosity(temperature, mass) {
  const x=min(6,max(0,(temperature-10)/5)),k=min(5,Math.floor(x))
  const j=mass<.20?0:mass<.30?1:2
  const f=clip((mass-fractions[j])/(fractions[j+1]-fractions[j]))
  const a=viscosity[j],b=viscosity[j+1]
  const lo=a[k]+(a[k+1]-a[k])*(x-k),hi=b[k]+(b[k+1]-b[k])*(x-k)
  return exp(lo+f*(hi-lo))
}
const waterRef=liquidViscosity(fit.temperature,0)
// The archived Aqueous preparation keeps its own fixed chamber. Only
// animals with this physical pump sample the calibrated volume.
function sampleChamber(cut) {
  const d=this.digest
  return this.signal(d.pureNL / d.cavity.chamberNL,cut)
}
export function attachCavity(w,a) {
  if(w.cut.oldCibarium || !a.thermal?.fluid)return
  const q=a.digest
  q.cavity??={chamberNL,conductance,inletViscosity:waterRef,outletViscosity:waterRef,
    temperature:fit.temperature,peakNL:0,totalTransferredNL:0}
  if(!w.cut.unpartitioned)q.cavity.tract??=newTract()
  q.cavity.storageNL??=hydraulicLimit(w.cut)
  q.cavity.limitedSteps??=0
  q.cavity.unavailableNL??=0
  const probe=a.brain?.feeding?.aqueous
  if(probe){
    if(probe.digest!==q)throw Error('Pharyngeal and oral reservoirs differ')
    probe.sample=sampleChamber
  }
}
// Keep the same bookkeeping as the earlier end-to-end solver. This is the
// only site debiting the source when the new pump is installed. Liquid can
// remain in the mouth when a droplet or contact disappears.
function empty(a,q,u,scale,cut) {
  const amount=min(q.volume,delta*2.1*scale*positive((u.swallow||0)-.025)*(.17+.83*(u.duct||0)))
  if(amount>0){
    const f=amount/q.volume, nutrient=q.nutrient*f, protein=q.protein*f, taste=q.taste*f
    const energy=nutrient*.042
    const r=reserves(a),fluid=a.thermal.fluid
    r.proteinIn+=protein
    r.proteinGut+=protein
    fluid.ingestedEnergy+=energy
    const water=q.waterNL*f
    fluid.swallowed+=water
    fluid.gut+=water
    q.pureSwallow=q.pureNL>0
    fluid.pure+=q.pureNL*f
    q.waterNL*=1-f
    q.pureNL*=1-f
    a.foodIntake+=amount
    a.gut+=nutrient
    q.volume-=amount
    q.nutrient-=nutrient
    q.protein-=protein
    q.taste*=1-f
    q.foregut+=taste
    const tract=q.cavity.tract
    if(tract){
      const ratio=split(u.duct||0,cut)
      deposit(tract,ratio,amount*mealNL,water,protein,energy,f)
      q.crop+=amount*ratio
    } else q.crop+=amount
    q.stored+=energy
  }
  return amount
}
function fill(q,f,u,capacity,scale){
  const opening=clip(1.4*(u.hinge||0)*((u.labL||0)+(u.labR||0))*.5)
  const suction=positive((u.suction||0)-.035), inlet=positive((u.pharynx||0)-.035)
  const demand=max(0,min(f.amount,capacity-q.volume,delta*1.25*scale*opening*suction*inlet))
  const remaining=q.cavity.storageNL/mealNL-q.crop-q.volume
  const amount=max(0,min(demand,remaining))
  if(amount<demand){
    q.cavity.limitedSteps++
    // Unsatisfied instantaneous flow at 0.5 ms resolution. This is not
    // swallowed fluid and is never debited to a dish or a body account.
    q.cavity.unavailableNL+=(demand-amount)*mealNL
  }
  if(q.cavity.tract && amount>0) sample(q.cavity.tract,f,amount*mealNL)
  f.amount-=amount
  q.volume+=amount
  q.waterNL+=amount*mealNL*(f.waterFraction??1)
  if(f.pure)q.pureNL+=amount*mealNL
  q.nutrient+=amount*f.nutrition
  q.protein+=amount*f.protein
  q.taste+=amount*f.sweetness
}
export function pumpLiquid(w,a,f){
  const q=a.digest,b=a.brain.feeding,fluid=q.cavity
  if(!fluid||!b.batch||!a.thermal?.fluid)return ingest(a,f)
  const batch=b.batch
  b.batch=null
  const u={...a.command}
  const capacity=fluid.chamberNL/mealNL
  const factor=capacity/.077*fluid.conductance
  const temp=fluid.temperature=temperatureAt(w.env,a.x,a.y,a.z)
  const constant=!!w.cut.fixedViscosity
  const mu=fluid.inletViscosity=constant?waterRef:liquidViscosity(temp,massFraction(f?.waterFraction??1))
  let volume=0
  for(let j=0;j<20;j++) {
    if(j) {
      oralSenses(a,batch)
      batch.bolus=q.volume/capacity
      b.advance(batch,batch.extension,batch.cut,relax)
      b.write(u)
    }
    const pressure=(u.swallow||0)
    const compression=pressure>.4||(q.compressing&&pressure>=.2)
    if(f&&!compression)fill(q,f,u,capacity,factor*(waterRef/mu))
    if(compression && q.volume>0) {
      // A mouthful remains a mixture after the fly leaves its source.
      fluid.outletViscosity=constant?waterRef:liquidViscosity(temp,massFraction(q.waterNL/(q.volume*mealNL)))
      const amount=empty(a,q,u,factor*(waterRef/fluid.outletViscosity),w.cut)
      if(!q.compressing&&pressure>.4&&amount>0){q.sips++;q.compressing=true}
      volume+=amount
    }
    if(pressure<.2)q.compressing=false
    fluid.peakNL=max(fluid.peakNL,q.volume*mealNL)
  }
  a.intake=volume/.01
  fluid.totalTransferredNL+=volume*mealNL
}
