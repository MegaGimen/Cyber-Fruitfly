import { dm5 } from '../motor/dm5.mjs'
import { WaterTaste } from '../motor/water.mjs'
import {pursuitMix} from '../motor/odor-history.mjs'
import {Compass} from '../motor/compass.mjs'
import {Proboscis} from '../motor/proboscis.mjs'
import {Feeding} from './feeding.mjs'
// Anatomical projections + reduced neuronal populations. Inputs: afferents and hormones only.
import {Legs} from '../motor/legs.mjs'
import {Flight} from '../motor/flight.mjs'
import {tarsal} from '../motor/body.mjs'
import {Pursuit} from '../motor/pursuit.mjs'
import net from '../ecology/circuits.json' with {type:'json'}
const {sin,cos,max,min,exp,abs,hypot,tanh,PI}=Math
export const dt=.01, W=52,H=32
export const clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v))
export const turn=a=>Math.atan2(sin(a),cos(a))
const sum=x=>x.reduce((s,t)=>s+t,0), dot=(row,x)=>{let s=0;for(let i=0;i<row.length;i++)s+=row[i]*x[i];return s}
const zeros=n=>new Float64Array(n)
export const mix=(x,y,period,seconds=dt)=>x+(y-x)*(1-exp(-seconds/period))
function sparse(row){return row.flatMap((v,i)=>v?[[i,v]]:[])}
const sparseDot=(row,x)=>{
 let s=0
 for(let j=0;j<row.length;j++)s+=row[j][1]*x[row[j][0]]
 return s
}
const normalized=row=>row.map(v=>v/(sum(row.map(abs))||1))
const odor=net.smell.w.map(row=>dot(normalized(row),net.smell.left))

const taste=net.taste[0].w.map(sum)
const song=net.song[0].w.map(sparse)
const proj=net.optic.w.map(normalized).map(sparse)
const down=net.down.w.map((row,i)=>row.map(w=>w/(sum(row.map(abs))+sum((net.relay.w[i-2]||[]).map(abs)))))
const relay=net.relay.w.map((row,i)=>row.map(w=>w/(sum(row.map(abs))+sum(net.down.w[i+2].map(abs)))))
import ext from './extra.json' with {type:'json'}
const {male:M,female:F}=ext
const mean=v=>sum(v)/v.length
const sigmoid=x=>1/(1+exp(-x))
const fire=(x,threshold,slope=12)=>sigmoid((x-threshold)*slope)
const rectify=x=>max(0,x)
const live=(cuts,name)=>1-Number(!!cuts[name])
// Fixed, shared contact scale per projection. Never divide a cell by its
// own row sum when all afferents carry the same rate. Response saturation
// precedes population averaging. Scales are estimates, not efficacy data.
function transform(mat,scale){
 const rows=mat.w.map(sparse)
 return x=>rows.map(row=>1.75*tanh(.65*sparseDot(row,x)/scale))
}
const chain=(layers,scales)=>layers.map((m,i)=>transform(m,scales[i])).reduce((a,b)=>x=>b(a(x)))
import waterHalt from '../motor/water-halt.json' with {type:'json'}
const offPath=chain(M.halt,[160,120,760])
const waterStop=chain([waterHalt,...M.halt.slice(1)],[160,120,760])
// Keep absolute signed weights within each stage. Use a common scale per projection.
// The untreated preparation preserves the anatomical side imbalance.
// In the reference condition a common-mode interneuron subtracts the response
// expected at the two sides' mean input. No external bearing enters this path.
function pathway(layers){
 const maps=layers.map(m=>{
  const scale=max(...m.w.map(row=>sum(row.map(abs))))
  const rows=m.w.map(sparse)
  return x=>rows.map(row=>tanh(sparseDot(row,x)/scale))
 })
 const project=(x,trace,offset)=>{
  let v=x
  for(let i=0;i<maps.length;i++){
   v=maps[i](v)
   if(trace&&i<2){trace.set(v,offset);offset+=v.length}
  }
  return v
 }
 const norm=project([.001,.001]).map(v=>v/.001)
 return (x,common,natural,trace,offset)=>{
  const active=project(x,trace,offset),base=project([common,common])
  return active.map((v,i)=>natural*v/mean(norm)+(1-natural)*(v-base[i])/norm[i])
 }
}
const olA=pathway(M.odorA),olB=pathway(M.odorB)
const femaleScale={sag:87,pc:82,receptive:265,song:85,ovigate:29,release:12.5,inh:122,egg:87.5,feedback:114}
const female=Object.fromEntries(Object.entries(F).map(([k,v])=>[k,transform(v,femaleScale[k])]))
const pher=transform(M.pheromone,5),songDrive=chain(M.social,[38,466])
const jo=transform(M.groom,61),va=transform(net.scent,1500)
const uniform=(projection,value)=>new Array(projection.src.length).fill(value)
export class Brain{
 constructor(sex){
  this.male=Number(sex==='M');this.female=1-this.male
  this.compass=new Compass();this.mouth=new Proboscis();this.pursuit=new Pursuit();this.feeding=new Feeding();this.legs=new Legs();this.wings=new Flight();this.r=this.legs.r;this.phase=0;this.activity=0
  this.base=zeros(275);this.lc=zeros(275);this.v=zeros(8)
  this.pc=zeros(10);this.inh=zeros(2);this.ex=zeros(2)
  for(const key of 'mn pip gf jump pn olf chem retina steer visual snpfr akhr tyrR P1 ast crz dopamine pCd food vpo ovi oviIN sag sound grip contact pressure vCrz ssft copDA copGABA dismount release spr brake halt goal display mate grooming flight descend power fatigue wander rest advance senseL senseR turnL turnR hunger scent alarm landing eggSignal proximity songMotor eject rawMN9 gustatory spontaneous'.split(' '))this[key]=0
 }
 chemistry(s,h,cut={},seconds=dt){
  // Peripheral presynaptic facilitation. Receptor abundance responds slowly to insulin.
  const lp=(key,x,period)=>this[key]=mix(this[key],x,period,seconds)
  lp('snpfr',live(cut,'sNPF')*(1-h.insulin),.36)
  lp('akhr',live(cut,'AKHR')*fire(h.akh-.52*h.insulin,.15,7),.13)
  lp('ast',live(cut,'Dh31R')*h.dh31,.14)
  lp('crz',live(cut,'Dh31R')*h.dh31,.2)
  const gain=.33+1.32*this.snpfr
  const l=live(cut,'smell')*gain*s.left, r=live(cut,'smell')*gain*s.right
  lp('senseL',odor[0]*l+(1-odor[0])*r,.022)
  lp('senseR',odor[1]*l+(1-odor[1])*r,.022)
  // Strong vinegar stimuli also recruit DM5. Same physical odor field,
  // separate response curve. No negative valence assigned to pure water.
  if(s.dm5L!==undefined&&!cut.DM5&&!cut.smell){
   this.dm5=dm5(s,h.insulin,cut)
   this.dm5Turn=cut.localDM5?0:mix(this.dm5Turn||0,tanh(2120*this.dm5.bias)*.5*(this.dm5.left+this.dm5.right),.033,seconds)
  }else{this.dm5=null;this.dm5Turn=0}
  const pn=[this.senseL,this.senseR]
  this.pn=mean(pn)
  const raw=Number(!!cut.noBalance)
  const [l1,r1]=olA(pn,this.pn,raw,this.wings.lh,0),[l2,r2]=olB(pn,this.pn,raw,this.wings.lh,8)
  const a=live(cut,'olfA'),b=live(cut,'olfB')
  if(!a)this.wings.lh.fill(0,0,8)
  if(!b)this.wings.lh.fill(0,8)
  const odorL=(a*l1+b*l2)*.5,odorR=(a*r1+b*r2)*.5
  lp('olf',(odorL-odorR)/(.12+this.pn),.033)
  const receptor=va(uniform(net.scent,live(cut,'pheromone')*s.social))
  const pC=pher(receptor)
  lp('chem',mean(pC)*2.75,.055)
  const sweet=this.environment?this.environment.taste(s,cut):s.sweet*live(cut,'taste')
  // Gr5a terminal gain in the nutritional preparation. Only the s.taste
  // signal is facilitated; pure water never recruits the sweet pathway.
  const facilitation=cut.DopEcR?0:(s.dopamineGain??0)
  lp('gustatory',facilitation?clamp(sweet*(1+facilitation)):sweet,.018)
  lp('tyrR',fire(.85*this.akhr+.35*this.pn+.6*this.gustatory-.81*h.tyramine-.5*this.ast,.12,9),.064)
  const stretch=s.native&&!cut.Piezo?fire(s.waterLips?s.crop*150/374:s.crop,.36,18):0
  lp('hunger',fire(-.96*stretch+.9*this.akhr+.8*this.tyrR-.48*this.ast,.57,8),.07)
  const tasteIn=taste.map(w=>tanh(.05*w*this.gustatory))
  this.rawMN9=clamp(sum(net.taste[1].w.map(w=>dot(w,tasteIn)))/10)
  return {pC,stretch}
 }
 pauseInput(cut,seconds=dt){
  const waterBrake=this.water&&!cut.waterHalt?-mean(waterStop(this.water.afferent)):0
  const off=waterBrake-mean(offPath(uniform(M.halt[0],this.environment?.segment??this.gustatory)))
  this.halt=mix(this.halt,live(cut,'halt')*off*clamp(this.mn*2.5+this.ovi*2),.027,seconds)
 }
 oral(s,stretch,cut={}){
  const lp=(key,x,period)=>this[key]=mix(this[key],x,period)
  let waterDrive=0
  if(s.waterLips){
   this.water??=new WaterTaste()
   // Saturating osmosensory gain and a tonic feeding restraint.
   const drive=s.thirst*s.biT
   const acceptance=drive*drive/(drive*drive+.24**2)
   waterDrive=this.water.sample(s,cut)*acceptance*(1-stretch)*(1-this.alarm)
  }
  const sugarGain=s.waterLips?(1-s.biT**2):1
  const sugarDrive=sugarGain*this.rawMN9*fire(this.hunger+.48*this.mn-.64*stretch-.8*this.ovi-.9*this.alarm-.25*this.ast,.32,12)
  lp('mn',live(cut,'MN9')*clamp(waterDrive+sugarDrive),.035)
  this.mouth.update(this.gustatory,this.mn,cut,s.oral,this.water?.input)
  this.feeding.update(s,this.mouth.pump,cut)
 }
 update(s,h,cut={}){
  const lp=(key,x,period)=>this[key]=mix(this[key],x,period)
  const {pC,stretch,chemicalProjection}=this.chemistry(s,h,cut)
  const {lc,v}=this
  const peak=this.pursuit.update(this,s,cut)
  this.retina=peak
  for(let i=0;i<4;i++){
   const gated=i<2?this.pursuit.gains[i]:1
   const disabled=cut.track||(i<2?cut.AOTU019:cut.AOTU025)
   v[i]=mix(v[i],disabled?0:gated*sparseDot(proj[i],lc),.012)
  }
  for(let i=0;i<4;i++){
   const h=dot(down[i],v)+(i>=2?dot(relay[i-2],[v[4],v[5]]):0)
   v[i+4]=mix(v[i+4],h,.014)
  }
  this.visual=tanh(40*(v[6]-v[7]))
  const inter=song.map(row=>tanh(.006*sparseDot(row,lc)))
  const visualSong=clamp(sum(net.song[1].w.map(w=>dot(w,inter)))/16)
  // An independent assay can measure other converging afferents at
  // these same two pIP10 neurons. Use one projection per update.
  const socialPN=chemicalProjection??mean(songDrive(pC))
  // Persistent motivational drive and multimodal courtship input.
  lp('pCd',this.male*fire(.56*this.pCd+.48+.36*h.tyramine-1.55*h.satiety,.5,8),.62)
  lp('dopamine',live(cut,'dopamine')*this.pCd*fire(.78-h.satiety,.21,10),.12)
  lp('P1',this.male*live(cut,'P1')*fire(1.38*this.chem+.23*h.tyramine+.25*this.crz+.48*peak+.35*this.dopamine-1.4*this.tyrR-1.3*h.satiety,1.09,10),.12)
  lp('pip',live(cut,'song')*this.P1*tanh(visualSong+socialPN*3),.064)
  lp('pressure',s.pressure,.045)
  lp('contact',s.touch,.052)
  // Abdominal opposing populations. Contact recruits persistent excitation and slower inhibition.
  lp('copDA',this.male*this.pressure*(.6+.4*this.dopamine),.075)
  lp('copGABA',live(cut,'copGABA')*this.male*this.pressure,s.native?680:1.06)
  // Abdominal corazonin and downstream serotonergic output are functional
  // populations. Do not substitute the brain's CRZ01/02 or a release event.
  lp('vCrz',this.male*live(cut,'vCrz')*this.pressure,s.native?280:.39)
  lp('ssft',live(cut,'ssft')*this.pressure*this.vCrz*fire(this.vCrz,.63,18),s.native?95:.095)
  lp('release',this.male*fire(1.5*this.copGABA-.62*this.copDA,.55,18),.072)
  // Female-specific v783 circuit. No numeric ID is ever shared with the male graph.
  // SP receptor occupancy rather than a linear decrement of ascending excitation.
  lp('spr',this.female*live(cut,'SPR')*h.sp**3/(.26**3+h.sp**3),.04)
  this.sag=this.female*live(cut,'SAG')*(1-this.spr)
  const sagPC=female.sag(uniform(F.sag,this.sag)),rec=female.pc(this.pc)
  for(let i=0;i<this.pc.length;i++)this.pc[i]=mix(this.pc[i],this.female*live(cut,'pC1')*clamp(.87*sagPC[i]+.64*rec[i]),.065)
  const receptive=mean(female.receptive(this.pc))
  lp('sound',s.sound*live(cut,'hearing'),.105)
  const en=mean(female.song(uniform(F.song,this.sound)))
  lp('vpo',this.female*live(cut,'reject')*fire(.62*receptive+1.3*en-.57*this.hunger-1.1*this.pressure,.80,18),.19)
  const pcIn=female.ovigate(this.pc),feedback=female.feedback(this.ex)
  const block=female.inh(this.inh)
  for(let i=0;i<2;i++){
   this.inh[i]=mix(this.inh[i],live(cut,'oviIN')*clamp(pcIn[i]*1.45+.17*feedback[i]),.1)
   this.ex[i]=mix(this.ex[i],this.female*live(cut,'substrate')*rectify(s.texture+block[i]),.08)
  }
  this.oviIN=mean(this.inh)
  lp('eggSignal',this.female*h.load,.12)
  const eggCurrent=mean(female.egg(this.ex))+mean(female.release(this.inh))
  lp('ovi',this.female*live(cut,'oviDN')*fire(1.15*eggCurrent+.8*this.eggSignal-.3*this.hunger,1.14,14),.12)
  // Competing descending drives; fitted by hand, not a discrete state machine.
  this.wings.afferents(s,this.legs,cut)
  this.gf=mean(this.wings.gf)
  this.jump=mean(this.wings.jump)
  lp('alarm',clamp(1.95*this.wings.startle+this.alarm*.81),.046)
  this.oral(s,stretch,cut)
  const field=this.environment
  if(field)field.songAdapt+=.017*(this.songMotor-field.songAdapt)
  const adaptation=field?3.1*field.songAdapt-.58*this.songMotor:0
  lp('songMotor',fire(this.pip*2+this.contact*.86-(s.native?3.8:1)*this.pressure-1.5*this.alarm-adaptation,1.01,14)*this.pip,.07)
  lp('mate',fire(1.6*this.songMotor+this.contact-.9*this.alarm-1.6*this.pressure-2*this.release,1.22,13)*this.male,.22)
  const patchSeek=clamp(this.eggSignal*1.9-1.1*this.oviIN)
  lp('food',tanh(this.pn*20)*clamp(this.hunger+patchSeek),.058)
  const visionDrive=fire(peak,.035,105)
  // In the internal-state model the hunger-sensitive TyrR/P1 relay
  // modulates pursuit. Do not impose an additional food-first priority.
  const foodVeto=s.waterLips?0:6*this.food
  lp('goal',visionDrive*(.35+.65*fire(this.P1+.55*h.tyramine,.3))*exp(-foodVeto-4*h.satiety),.051)
  // Noise is independent of the sensory scene. Adaptation and sensory inhibition shape pauses.
  lp('spontaneous',s.noise,.22)
  lp('wander',s.diffuse,.16)
  lp('fatigue',this.advance,2.8)
  lp('rest',fire(this.fatigue-1.3*this.spontaneous-this.goal-this.food,.79,15),.13)
  const antennal=s.native?1.63*s.groomReflex:mean(jo(uniform(M.groom,s.dust)))
  lp('grooming',live(cut,'groom')*fire(antennal+this.rest*.56-this.goal-this.food-2*this.alarm,.86,16),.11)
  this.pauseInput(cut)
  const impact=s.native?this.contact*(.7+.45*this.P1):0
  // Singing commonly coexists with locomotion. Preserve deceleration
  // without stopping the leg rhythm for the duration of the bout.
  const songBrake=field?.36*this.songMotor+.52*this.vpo:2*this.vpo+3*this.songMotor
  const wake=s.wake??1, capacity=s.capacity??1
  lp('brake',clamp((1-wake)+(s.waterLips&&!cut.perBrake?this.mouth.pump:0)+impact+this.halt+this.grooming+this.rest+songBrake+this.pressure+this.ovi),.03)
  const m=this.environment
  if(m){m.sense(s,cut);m.premotor(this,s,cut);this.legs.tempo=s.tempo}
  const wall=s.wallR-s.wallL
  const avoid=cut.blind?0:tanh(4*wall+1.3*this.wander*s.front+(m?2*m.bias:0))*max(s.wallL,s.wallR,s.front)
  // Optional mushroom-body output. The arena never passes an odor ID or chosen action.
  const recall=this.memory?.sample(s,h,cut,dt)??0
  this.searchMap?.orient(s,cut,dt)
  const wind=this.compass.step(s,this.pn,cut)
  const home=this.searchMap?.guide(s,this,cut,dt)??0
  const persistence=this.compass.confidence
  const steering=(1+.32*this.compass.turnGain)*wind*(.12+.88*this.hunger)
  const odorGuide=m?.flight?.history?pursuitMix(this,wind,cut,true):this.food*tanh((m?2120:560)*this.olf)*(1-.62*persistence)+steering
  const orientation=live(cut,'DNa02')*(recall+home+odorGuide+this.goal*this.visual-this.dm5Turn)
  const explore=this.wander*1.34*exp(-5*(this.food+this.goal))
  const spontaneous=this.tonicNoise?.step(s,dt,cut)??0
  const direction=m
   ? (orientation*m.steerGain+spontaneous+(cut.DNa02?0:m.turn+1.45*m.sugarTurn)+m.explore)*(1-abs(avoid))+1.55*avoid
   : orientation*(1-abs(avoid))+1.4*avoid+explore
  lp('turnL',rectify(direction),.028);lp('turnR',rectify(-direction),.028)
  this.steer=tanh(this.turnL-this.turnR)
  const search=(.51+.16*this.akhr+.08*this.spontaneous)*(m?m.vigor:1)
  lp('advance',live(cut,'walk')*clamp((search+.55*this.goal+.39*this.food)*(1-this.brake)*(m?1-m.brake:1)+this.alarm),.044)
  lp('landing',clamp(this.contact+this.brake+(m?m.landing:0)+fire(this.pn,.65)*this.food+.6*this.wings.reach),.038)
  this.wings.recruit(this,s,cut)
  if(s.native)this.jump=mean(this.wings.jump)
  this.wings.thoracic(cut)
  this.flight=mean(this.wings.drive)
  this.power=mean(this.wings.power.rate)
  this.legs.touchDrive(s,cut)
  this.legs.postureDrive(this.wings.long,cut)
  this.legs.landingDrive(this.wings.land)
  const ground=s.pads??clamp(s.foot+mean(this.legs.extension)*.2)
  // MDN/LBL40 can recruit the leg network even when the forward
  // drive is inhibited. This shared rhythm input is a hypothesis.
  const reverse=m&&!cut.walk&&!cut.reverseDrive?mean(this.legs.rev):0
  this.legs.update(capacity*wake*clamp(this.advance+1.1*reverse),wake*this.turnL,wake*this.turnR,ground,cut)
  this.phase=this.legs.phase[0]
  this.activity=this.legs.activity
  lp('eject',this.ovi*(1-this.alarm)*(1-this.pressure),.1)
  return this.output(cut)
 }
 output(cut={}){
  const u={release:this.release,pump:this.mn,wing:this.songMotor,groom:this.grooming,
   transfer:this.ssft,grip:this.mate*(1-this.release),open:this.vpo,ovipositor:this.eject}
  this.mouth.write(u)
  this.feeding.write(u)
  this.wings.write(u)
  tarsal(u,this.legs)
  return Object.freeze(u)
 }
}

// Scalar larval feeding proxy, no transfer of adult-specific cell IDs.
export function larvalPump(larva,stimulus,cut){
 larva.pharynx=mix(larva.pharynx,stimulus,.06)
 larva.pump=mix(larva.pump,live(cut,'larval')*tanh(4*larva.pharynx),.05)
 return larva.pump
}
