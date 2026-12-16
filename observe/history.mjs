import {snapshot,annotated,flightCells} from './activity.mjs'
import {dt,labels} from '../endocrine/life.mjs'

function flyFrame(a){
 const b=a.brain
 // The mapped population indices must match brain-data.mjs. Snapshot now, even
 // if the overlay is closed, so opening it on an old frame never reads the future.
 const neural=snapshot(a),m=a.body,f=b.wings,d=b.feeding
 const leg=new Float32Array(32)
 leg.set(b.legs.phase);leg.set(b.legs.recruit,6);leg.set(b.legs.stride,12);leg.set(b.legs.extension,18);leg.set(b.legs.lean,24);leg.set(b.legs.rev,26)
 const pose={x:a.x,y:a.y,z:a.z,yaw:a.yaw,turn:a.turn,v:a.speed,leg,
  changed:b.memory?.changed||0,pam:b.memory?.mb?.pam||0,mbon:b.memory?.value||0,lift:m.lift,wingL:m.left,wingR:m.right,beat:m.beats/27.25,pitch:m.pitch,jump:m.strain,
  gulp:d.swallow,crop:a.digest.crop,entry:d.entry,sips:a.digest.sips,bolus:d.fill,
  ipc:a.endocrine.ipc.reduce((s,x)=>s+x,0)/16,taRatio:.7+.3*a.h.tyramine,
  backward:b.legs.rev.reduce((t,x)=>t+x,0)/6,mdn:b.legs.mdn.reduce((t,x)=>t+x,0)/4,
  hinge:b.mouth.hinge,labL:b.mouth.lab[0],labR:b.mouth.lab[1],pump:a.muscle.pump||0,song:a.muscle.song||0,groom:a.muscle.groom||0,sex:a.sex,alive:a.alive,
  h:{...a.h},energy:a.e,mn:b.mn,pip:b.pip,vpo:b.vpo,ovi:b.ovi,P1:b.P1,hunger:b.hunger,
  pair:a.pair,foodIntake:a.foodIntake,id:a.id,
  state:!a.alive?labels.dead:a.z>.5?(m.lift>3?'飞行':a.vz>0?'跃起':'下落'):a.mode==='fly'||a.mode==='airtrack'?'近地':
    m.vx*Math.cos(a.yaw)+m.vy*Math.sin(a.yaw)<-1&&b.legs.rev.some(x=>x>.5)?'后退':labels[a.mode]}
 let in1=0
 for(const value of d.in1)in1+=value/d.in1.length
 const meters=[b.retina,b.pn,b.activity,b.power,
   (f.vertical[0]+f.vertical[1])*.5,m.frequency,m.left,m.right,
   b.mn,d.swallow,in1,d.entry,
   pose.mdn,pose.backward,(f.jump[0]+f.jump[1])*.5,pose.ipc,
   Math.max(...b.compass.epg),Math.max(...b.compass.h),b.compass.confidence,b.compass.error]
 return {pose,neural,meters,spikes:Uint32Array.from(f.power.spikes)}
}

export class Timeline{
 constructor(w,seconds=60){
  this.w=w;this.capacity=1+Math.round(seconds/dt)
  this.frames=new Array(this.capacity)
  this.end=this.tick=0
  this.record()
 }
 get first(){return Math.max(0,this.end-this.capacity+1)}
 record(){
  const w=this.w
  this.frames[this.end%this.capacity]={tick:this.end,t:this.end*dt,point:w.lure&&{...w.lure},
   walls:w.stats?.map(s=>({over:s.over,around:s.around,top:s.top||0,collisions:s.collisions,clear:s.minClearance})),
   food:w.food.map(f=>f.amount),flies:w.flies.map(flyFrame)}
 }
 seek(n){this.tick=Math.max(this.first,Math.min(this.end,Math.round(n)))}
 advance(){
  if(this.tick===this.end){
   this.w.step();this.end++;this.record()
  }
  this.tick++
 }
 point(p){
  if(!this.w.lure||this.tick!==this.end)return
  this.w.drift=null
  this.w.lure={...p}
  this.record()
 }
 detail(index){
  const frame=this.frames[this.tick%this.capacity]
  const f=frame.flies[index]||frame.flies[0]
  const spikes=flightCells.map(([bodyId,type],i)=>[bodyId,type,Array.from(f.spikes).flatMap((bits,ms)=>bits>>i&1?[ms]:[])])
  return {seconds:frame.t,tick:frame.tick,subject:f.pose.id,food:frame.food,point:frame.point,walls:frame.walls,
   pose:{...f.pose,leg:Array.from(f.pose.leg)},legOrder:'T1L T1R T2L T2R T3L T3R',
   legChannels:'phase[6] recruitment[6] stride[6] extension[6] coxaLean[2] reverse[6]',
   relativeResponseColumns:['MaleCNS bodyId','type or instance','model display signal'],
   responses:annotated(f.neural),spikeColumns:['MaleCNS bodyId','type','ms bins since previous frame (0..9)'],spikes}
 }
 sample(index,brain){
  const f=this.frames[this.tick%this.capacity]
  const a=f.flies[index]||f.flies[0]
  let trail
  if(f.walls){
    const start=Math.max(this.first,this.tick-300)
    const n=Math.floor((this.tick-start)/2)+1
    trail=new Float32Array(n*3)
    for(let j=0;j<n;j++){
      const v=this.frames[(this.tick-2*j)%this.capacity].flies[0].pose
      trail[j*3]=v.x;trail[j*3+1]=v.y;trail[j*3+2]=v.z+1.25
    }
  }
  return {...f,trail,first:this.first,end:this.end,flies:f.flies.map(v=>v.pose),
   neural:brain?a.neural:null,meters:brain?a.meters:null}
 }
}
