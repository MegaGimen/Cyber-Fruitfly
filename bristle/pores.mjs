// Cell-to-shaft identities are not known. Use a fixed rank permutation on
// each lobe before the trial. No readout cell or target selects a site.
import {JointAfferents,sites as waterCells} from '../dew/receptor.mjs'
import {side,sugar,indices,types}from '../sap/domain.mjs'
import {initialHz,phasic,ratio} from '../sap/receptor.mjs'
import {Whiskers,labels}from './tips.mjs'
import {BristleField,lobes,bristles,rate}from './receiver.mjs'
import {build,placeMouth}from '../labella/placement.mjs'
import waveform from '../dew/bins.json'with{type:'json'}
function permute(i,key) {
 let x=(i^key)>>>0
 x=Math.imul(x^(x>>>16),0x7feb352d)
 x=Math.imul(x^(x>>>15),0x846ca68b)
 return (x^(x>>>16))>>>0
}
function match(group,allowed,key){
 const mapped=new Map()
 for(let k=0;k<2;k++){
  const sorted=group.filter(v=>v[1]===k).sort((a,b)=>permute(a[0],key)-permute(b[0],key))
  if(!sorted.length||sorted.length>allowed.length)throw Error('没有足够的同侧感毛')
  const candidates=allowed.map(j=>j+31*k).sort((a,b)=>permute(a,key^0x68bc21eb)-permute(b,key^0x68bc21eb))
  for(const [n,[cell]] of sorted.entries())mapped.set(cell,candidates[n])
 }
 const paired=group.map(([i,h])=>{
   const slot=mapped.get(i)
   if(!Number.isInteger(slot)||h!==Math.floor(slot/31))throw Error('感毛侧别不一致')
   return slot
 })
 if(new Set(paired).size!==group.length)throw Error('同一受器组使用重复位置')
 return paired
}
const ord=labels.map((k,i)=>i)
const w=waterCells.map(([i,h])=>[indices[i],h])
const taste=sugar.map(i=>[indices[i],side(i)==='L'?0:1])
const hair=bristles.map((i,j)=>[i,lobes[j]])
export function matchSites(options={}){
 const map=options.mapId??0
 const key=permute(map,0x611f230)
 const I=options.I??'omit'
 return {
  water:match(w,ord.filter(j=>options.longOnly?labels[j][0]==='L':labels[j][0]!=='I'),key),
  sweet:match(taste,ord.filter(j=>I!=='omit'||labels[j][0]!=='I'),key),
  hair:match(hair,ord,key)
 }
}
// Both modalities may read the same set of sites but feed separate cells.
export class Sensilla extends BristleField {
 constructor(seed,options={}){
  super(seed)
  this.cfg=options
  this.correspondence=matchSites(options)
  this.atlas=new Whiskers({frame:options.frame??'direct',deg:options.deg??0,I:options.I??'omit'})
  this.probe=build()
  this.wet=[0,0]
  this.below=[0,0]
  this.chemicals=null
  this.activeSites=new Uint8Array(62)
 }
 update(pose,hit,food,blocked=false){
   this.chemicals=food
   this.wet.fill(0);this.below.fill(0)
   this.activeSites.fill(0)
   if(pose){
    const {masks,below}=this.atlas.sample(placeMouth(pose,this.probe),food)
    for(let h=0;h<2;h++){
      this.wet[h]=masks[h]
      this.below[h]=below[h]
      for(let j=0;j<31;j++)this.activeSites[h*31+j]=(masks[h]>>>j)&1
    }
   }else{
    this.atlas.hit.fill(-1)
    this.atlas.depth.fill(0)
   }
   if(this.cfg.surfaceTouch)return super.update(pose,hit,food,blocked)
   this.active=0
   for(const [j,slot]of this.correspondence.hair.entries()){
     const delta=blocked?0:this.atlas.depth[slot]
     if(delta>12)this.extreme++
     this.bend[j]=Math.min(12,delta)
     this.hz[j]=rate(delta)
     if(delta){
       this.integral+=this.hz[j]*.01
       this.active++
       this.long=Math.max(this.long,++this.streak[j])
     }else this.streak[j]=0
   }
 }
 food(slot){
   if(!this.activeSites[slot])return null
   return this.chemicals[this.atlas.hit[slot]]??null
 }
}
export class TipAfferents extends JointAfferents {
 constructor(settings){
  super(settings)
  this.sensilla=settings.field
  this.sugarTime=new Float64Array(sugar.length)
  this.waterTime=new Uint32Array(waterCells.length)
  this.grnSweet=new Float64Array(sugar.length)
  this.grnWater=new Float64Array(waterCells.length)
  this.wetPores=[0,0];this.tastePores=[0,0]
 }
 sample(legs,lips,nutritional,cut,wet){
  this.nutritional=nutritional;this.cut=cut
  // A physical surface contact is not silently relabelled as pore contact.
  // The old inputs are replaced inside each dose before neural propagation.
  super.sample(legs,lips,nutritional,cut,wet)
 }
 apply(){
  const {sensilla:m,cut}=this
  this.wetPores.fill(0);this.tastePores.fill(0)
  if(m.cfg.surfaceTaste)return
  const gone=cut.labellar||cut.taste
  const g=this.brain.graph
  this.hz.fill(0);this.weights.fill(0)
  for(let j=0;j<sugar.length;j++){
   const [i,h]=[sugar[j],taste[j][1]]
   const item=m.food(m.correspondence.sweet[j])
   const mm=(!gone&&!cut[types[i]]&&item?.amount>0&&!item.pure&&item.sweetness>0)?item.sucroseMM:0
   const time=this.sugarTime[j]
   const frequency=mm?initialHz(mm)*(this.opts.adapt?phasic(mm,time):1):0
   this.sugarTime[j]=mm?Math.min(7,time+.01):time*Math.exp(-.01*Math.log(20)/this.opts.recovery)
   this.grnSweet[j]=this.rank[this.foot.length+j]=frequency
   const strength=ratio(mm,this.nutritional,this.opts.state)
   g.sign[i]=this.original[i]*strength
   if(mm>0){
    this.hz[h]=Math.max(this.hz[h],frequency)
    this.weights[h]=Math.max(this.weights[h],strength)
    this.tastePores[h]++
   }
  }
  for(let h=0;h<2;h++)if(!this.tastePores[h])this.weights[h]=1
  for(const [j,[i,h]]of waterCells.entries()){
   const item=m.food(m.correspondence.water[j])
   const yes=!gone&&!cut.ppk28&&!cut.LB3a&&item?.amount>0&&item.pure&&this.active.includes(i)
   let f=0
   if(yes){
    this.wetPores[h]++
    const t=this.waterTime[j]++
    if(m.cfg.timed&&t>=200)throw Error('超出两秒原始记录范围')
    f=m.cfg.timed?waveform.corrected[Math.floor(t/20)]:this.waterHz
   }else this.waterTime[j]=0
   this.grnWater[j]=this.rank[this.base+j]=f
  }
 }
 tonic(){this.apply();super.tonic()}
 events(){this.apply();super.events()}
}
