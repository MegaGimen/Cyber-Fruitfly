import {dt,labels} from '../endocrine/life.mjs'

function flyFrame(a){
 const b=a.brain
 // The mapped population indices must match brain-data.mjs. Snapshot now, even
 // if the overlay is closed, so opening it on an old frame never reads the future.
 const neural=new Float32Array(335)
 neural.set(b.lc);neural.set(b.v,275)
 neural[283]=b.senseL;neural[284]=b.senseR
 for(let i=0;i<20;i++)neural[285+i]=b.r[i]/20
 neural.fill(b.jump,305,307);neural.fill(b.power,307,331)
 neural.fill(b.mn,331,333);neural.fill(b.pip,333)
 const pose={x:a.x,y:a.y,z:a.z,yaw:a.yaw,turn:a.turn,v:a.speed,phase:b.phase,wing:b.power,
  pump:a.muscle.pump||0,song:a.muscle.song||0,groom:a.muscle.groom||0,sex:a.sex,alive:a.alive,
  h:{...a.h},energy:a.e,mn:b.mn,pip:b.pip,vpo:b.vpo,ovi:b.ovi,P1:b.P1,hunger:b.hunger,
  pair:a.pair,foodIntake:a.foodIntake,id:a.id,
  state:!a.alive?labels.dead:a.z>.5?'飞行':a.mode==='fly'||a.mode==='airtrack'?'近地':labels[a.mode]}
 return {pose,neural,meters:[b.retina,b.pn,b.activity,b.power]}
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
  this.w.lure={...p}
  this.record()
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
