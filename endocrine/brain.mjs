// Anatomical projections + reduced neuronal populations. Inputs: afferents and hormones only.
import net from '../ecology/circuits.json' with {type:'json'}
const {sin,cos,max,min,exp,abs,hypot,tanh,PI}=Math
export const dt=.01, W=52,H=32
export const clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v))
export const turn=a=>Math.atan2(sin(a),cos(a))
const sum=x=>x.reduce((s,t)=>s+t,0), dot=(row,x)=>{let s=0;for(let i=0;i<row.length;i++)s+=row[i]*x[i];return s}
const zeros=n=>new Float64Array(n)
export const mix=(x,y,period)=>x+(y-x)*(1-exp(-dt/period))
function sparse(row){return row.flatMap((v,i)=>v?[[i,v]]:[])}
const sparseDot=(row,x)=>{let s=0;for(const [i,w] of row)s+=w*x[i];return s}
const normalized=row=>row.map(v=>v/(sum(row.map(abs))||1))
const cpg=net.cpg.w.map(sparse)
const odor=net.smell.w.map(row=>dot(normalized(row),net.smell.left))

const looming=net.giant.w.map(sum)
const taste=net.taste[0].w.map(sum)
const song=net.song[0].w.map(sparse)
const proj=net.optic.w.map(normalized).map(sparse)
const down=net.down.w.map((row,i)=>row.map(w=>w/(sum(row.map(abs))+sum((net.relay.w[i-2]||[]).map(abs)))))
const relay=net.relay.w.map((row,i)=>row.map(w=>w/(sum(row.map(abs))+sum(net.down.w[i+2].map(abs)))))
// Horizontal dark-object detectors, 180 two-degree samples. Same visual field estimates as pursuit.py.
const kernels=net.az.map(az=>{
 const theta=Array.from({length:180},(_,i)=>turn((i*2-179-az)*PI/180)*180/PI)
 const center=normalized(theta.map(t=>exp(-.5*(t/8)**2))), surround=normalized(theta.map(t=>exp(-.5*(t/28)**2)))
 return [center,center.map((v,i)=>v-surround[i])]
})
import ext from './extra.json' with {type:'json'}
const {male:M,female:F}=ext
const mean=v=>sum(v)/v.length
const sigmoid=x=>1/(1+exp(-x))
const fire=(x,threshold,slope=12)=>sigmoid((x-threshold)*slope)
const rectify=x=>max(0,x)
const live=(cuts,name)=>1-Number(!!cuts[name])
// Fixed row normalization keeps relative synapse counts and transmitter sign.
const transform=mat=>{
 const ws=mat.w.map(normalized).map(sparse)
 return x=>ws.map(row=>sparseDot(row,x))
}
const chain=layers=>layers.map(transform).reduce((a,b)=>x=>b(a(x)))
const offPath=chain(M.halt)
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
 const project=x=>maps.reduce((v,f)=>f(v),x)
 const norm=project([.001,.001]).map(v=>v/.001)
 return (x,common,natural)=>{
  const active=project(x),base=project([common,common])
  return active.map((v,i)=>natural*v/mean(norm)+(1-natural)*(v-base[i])/norm[i])
 }
}
const olA=pathway(M.odorA),olB=pathway(M.odorB)
const female=Object.fromEntries(Object.entries(F).map(([k,v])=>[k,transform(v)]))
const pher=transform(M.pheromone),songDrive=chain(M.social)
const jo=transform(M.groom),wing=transform(M.wing),va=transform(net.scent)
const uniform=(projection,value)=>new Array(projection.src.length).fill(value)
export class Brain{
 constructor(sex){
  this.male=Number(sex==='M');this.female=1-this.male
  this.r=zeros(20);this.tmp=zeros(20);this.k=zeros(20);this.phase=0;this.activity=0
  this.base=zeros(275);this.lc=zeros(275);this.v=zeros(8)
  this.pc=zeros(10);this.inh=zeros(2);this.ex=zeros(2)
  for(const key of 'mn pip gf jump pn olf chem retina steer visual snpfr akhr tyrR P1 ast crz dopamine pCd food vpo ovi oviIN sag sound grip contact pressure copDA copGABA dismount release spr brake halt goal display mate grooming flight descend power fatigue wander rest advance senseL senseR turnL turnR hunger scent alarm landing eggSignal proximity songMotor eject rawMN9 gustatory spontaneous'.split(' '))this[key]=0
 }
 rhythm(input){
  const {r,k,tmp}=this
  for(let sub=0;sub<10;sub++){
   for(let j=0;j<2;j++){
    const y=j?tmp:r
    for(let i=0;i<20;i++){
     const size=net.cpg.size[i]
     const netI=(i<2?input:0)+.03*sparseDot(cpg[i],y)
     k[i]=(max(0,200*tanh((netI/size-7.5)/200))-y[i])/20
    }
    for(let i=0;i<20;i++)if(j)r[i]+=k[i];else tmp[i]=r[i]+k[i]/2
   }
  }
  this.activity=mix(this.activity,clamp(r[3]/3),.06)
  this.phase=Math.atan2((r[3]-10)/4.5,(r[2]-4)/1.8)
 }
 update(s,h,cut={}){
  // Peripheral presynaptic facilitation. Receptor abundance responds slowly to insulin.
  const lp=(key,x,period)=>this[key]=mix(this[key],x,period)
  lp('snpfr',live(cut,'sNPF')*(1-h.insulin),.36)
  lp('akhr',live(cut,'AKHR')*fire(h.akh-.52*h.insulin,.15,7),.13)
  lp('ast',live(cut,'Dh31R')*h.dh31,.14)
  lp('crz',live(cut,'Dh31R')*h.dh31,.2)
  const gain=.33+1.32*this.snpfr
  const l=live(cut,'smell')*gain*s.left, r=live(cut,'smell')*gain*s.right
  lp('senseL',odor[0]*l+(1-odor[0])*r,.022)
  lp('senseR',odor[1]*l+(1-odor[1])*r,.022)
  const pn=[this.senseL,this.senseR]
  this.pn=mean(pn)
  const raw=Number(!!cut.noBalance)
  const [l1,r1]=olA(pn,this.pn,raw),[l2,r2]=olB(pn,this.pn,raw)
  const a=live(cut,'olfA'),b=live(cut,'olfB')
  const odorL=(a*l1+b*l2)*.5,odorR=(a*r1+b*r2)*.5
  lp('olf',(odorL-odorR)/(.12+this.pn),.033)
  const receptor=va(uniform(net.scent,live(cut,'pheromone')*s.social))
  const pC=pher(receptor)
  lp('chem',mean(pC)*2.75,.055)
  const sweet=s.sweet*live(cut,'taste')
  lp('gustatory',sweet,.018)
  lp('tyrR',fire(.85*this.akhr+.35*this.pn+.6*this.gustatory-.81*h.tyramine-.5*this.ast,.12,9),.064)
  lp('hunger',fire(.9*this.akhr+.8*this.tyrR-.48*this.ast,.57,8),.07)
  const tasteIn=taste.map(w=>tanh(.05*w*this.gustatory))
  this.rawMN9=clamp(sum(net.taste[1].w.map(w=>dot(w,tasteIn)))/10)
  const {lc,base,v}=this
  const pix=cut.blind?[]:s.pixels
  let peak=0
  for(let i=0;i<275;i++){
   const [center,dog]=kernels[i];let c=0,h=0
   for(const j of pix){c+=center[j];h+=dog[j]}
   base[i]=mix(base[i],c,.12)
   lc[i]=mix(lc[i],max(h,0)*(.35+1.3*abs(c-base[i])),.012)
   peak=max(peak,lc[i])
  }
  this.retina=peak
  for(let i=0;i<4;i++)v[i]=mix(v[i],cut.track?0:sparseDot(proj[i],lc),.012)
  for(let i=0;i<4;i++){
   const h=dot(down[i],v)+(i>=2?dot(relay[i-2],[v[4],v[5]]):0)
   v[i+4]=mix(v[i+4],h,.014)
  }
  this.visual=tanh(40*(v[6]-v[7]))
  const inter=song.map(row=>tanh(.006*sparseDot(row,lc)))
  const visualSong=clamp(sum(net.song[1].w.map(w=>dot(w,inter)))/16)
  const socialPN=mean(songDrive(pC))
  // Persistent motivational drive and multimodal courtship input.
  lp('pCd',this.male*fire(.56*this.pCd+.48+.36*h.tyramine-1.55*h.satiety,.5,8),.62)
  lp('dopamine',live(cut,'dopamine')*this.pCd*fire(.78-h.satiety,.21,10),.12)
  lp('P1',this.male*live(cut,'P1')*fire(1.38*this.chem+.23*h.tyramine+.25*this.crz+.48*peak+.35*this.dopamine-1.4*this.tyrR-1.3*h.satiety,1.09,10),.12)
  lp('pip',live(cut,'song')*this.P1*tanh(visualSong+socialPN*3),.064)
  lp('pressure',s.pressure,.045)
  lp('contact',s.touch,.052)
  // Abdominal opposing populations. Contact recruits persistent excitation and slower inhibition.
  lp('copDA',this.male*this.pressure*(.6+.4*this.dopamine),.075)
  lp('copGABA',live(cut,'copGABA')*this.male*this.pressure,1.06)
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
  const loomingIn=live(cut,'blind')*s.expansion
  const gf=looming.map(x=>tanh(x*loomingIn/5000))
  lp('gf',live(cut,'escape')*mean(gf),.02)
  lp('jump',sum(net.jump.w.map(w=>dot(w,gf)))/90*live(cut,'escape'),.018)
  lp('alarm',clamp(5*this.jump+this.alarm*.83),.052)
  lp('mn',live(cut,'MN9')*this.rawMN9*fire(this.hunger+.48*this.mn-.8*this.ovi-.9*this.alarm-.25*this.ast,.32,12),.035)
  lp('songMotor',fire(this.pip*2+this.contact*.86-this.pressure-1.5*this.alarm,1.01,14)*this.pip,.07)
  lp('mate',fire(1.6*this.songMotor+this.contact-.9*this.alarm-1.6*this.pressure-2*this.release,1.22,13)*this.male,.22)
  const patchSeek=clamp(this.eggSignal*1.9-1.1*this.oviIN)
  lp('food',tanh(this.pn*20)*clamp(this.hunger+patchSeek),.058)
  const visionDrive=fire(peak,.035,105)
  lp('goal',visionDrive*(.35+.65*fire(this.P1+.55*h.tyramine,.3))*exp(-6*this.food-4*h.satiety),.051)
  // Noise is independent of the sensory scene. Adaptation and sensory inhibition shape pauses.
  lp('spontaneous',s.noise,.22)
  lp('wander',s.diffuse,.16)
  lp('fatigue',this.advance,2.8)
  lp('rest',fire(this.fatigue-1.3*this.spontaneous-this.goal-this.food,.79,15),.13)
  const antennal=mean(jo(uniform(M.groom,s.dust)))
  lp('grooming',live(cut,'groom')*fire(antennal+this.rest*.56-this.goal-this.food-2*this.alarm,.86,16),.11)
  const off=-mean(offPath(uniform(M.halt[0],this.gustatory)))
  lp('halt',live(cut,'halt')*off*clamp(this.mn*2.5+this.ovi*2),.027)
  lp('brake',clamp(this.halt+this.grooming+this.rest+2*this.vpo+3*this.songMotor+this.pressure+this.ovi),.03)
  const wall=s.wallR-s.wallL
  const avoid=tanh(4*wall+1.3*this.wander*s.front)*max(s.wallL,s.wallR,s.front)
  // Optional mushroom-body output. The arena never passes an odor ID or chosen action.
  const recall=this.memory?.sample(s,h,cut,dt)??0
  const orientation=live(cut,'DNa02')*(recall+this.food*tanh(560*this.olf)+this.goal*this.visual)
  const explore=this.wander*1.34*exp(-5*(this.food+this.goal))
  const direction=orientation*(1-abs(avoid))+1.4*avoid+explore
  lp('turnL',rectify(direction),.028);lp('turnR',rectify(-direction),.028)
  this.steer=tanh(this.turnL-this.turnR)
  const search=.51+.16*this.akhr+.08*this.spontaneous
  lp('advance',live(cut,'walk')*clamp((search+.55*this.goal+.39*this.food)*(1-this.brake)+this.alarm),.044)
  this.rhythm(365*tanh(this.advance*5))
  // Approach and touchdown compete with flight drive. Leg load feeds back to motor recruitment.
  lp('landing',clamp(this.contact+this.brake+fire(this.pn,.65)*this.food+.74*abs(avoid)),.038)
  const far=fire(.15-peak,.04,53)
  lp('flight',fire(1.5*this.goal*far+.83*this.food*exp(-3*this.pn)+2.6*this.alarm-1.6*this.landing+.24*this.flight,.57,14),.075)
  const axon=live(cut,'flight')*this.flight
  lp('power',mean(wing(uniform(M.wing,axon)))*clamp(1+.2*this.jump-.5*s.foot*this.landing),.05)
  lp('eject',this.ovi*(1-this.alarm),.1)
  return this.output(cut)
 }
 output(cut={}){
  const run=live(cut,'walk')*this.advance*this.activity
  const stop=1-this.brake
  const spread=this.power
  return Object.freeze({
   release:this.release,thrust:17*run+spread*(24+13*this.alarm),yaw:8*this.steer*(stop+this.alarm),
   lift:spread*(4+4*this.alarm),pump:this.mn,wing:this.songMotor,
   groom:this.grooming,grip:this.mate*(1-this.release),open:this.vpo,ovipositor:this.eject
  })
 }
}

// Scalar larval feeding proxy, no transfer of adult-specific cell IDs.
export function larvalPump(larva,stimulus,cut){
 larva.pharynx=mix(larva.pharynx,stimulus,.06)
 larva.pump=mix(larva.pump,live(cut,'larval')*tanh(4*larva.pharynx),.05)
 return larva.pump
}
