import {traceOdor,panorama} from '../motor/plume.mjs'
import {verticalImage,imageBuffer} from '../motor/retina.mjs'
import {Endocrine,gut,ingest,oralSenses} from './feeding.mjs'
import {die} from '../physiology/vital.mjs'
import {spend} from './reserves.mjs'
import {Thorax} from '../motor/body.mjs'
import {Brain,larvalPump,dt,W,H,clamp,mix,turn} from './brain.mjs'
export {dt,W,H}
const {min,max,cos,sin,hypot,exp,PI,abs}=Math
export const labels={coma:'热失能',search:'探索',rest:'停歇',groom:'清洁',odor:'循味',eat:'进食',pursue:'追踪',sing:'求偶振翅',mate:'配对',lay:'产卵',escape:'逃逸',fly:'飞行',airtrack:'空中追踪',dead:'死亡'}
function coupled(a,b){
 if(!a.physical)return hypot(a.x-b.x,a.y-b.y,a.z-b.z)<4.3
 // The mesh lacks genitalia. Require aligned axes, posterior proximity
 // and body contact. A head-on collision is insufficient.
 const pa=a.physical,pb=b.physical
 const [x,y,z]=pa.tail
 return pa.pressure>.06&&pb.pressure>.06&&cos(a.yaw-b.yaw)>.55&&
   pa.up>.25&&pb.up>.25&&hypot(x-pb.tail[0],y-pb.tail[1],z-pb.tail[2])<1.75
}
function detach(a){a.pair=0;a.partner=0}
export class World{
 constructor(seed=42,preset='garden'){
  this.seed=seed;this.t=0;this.preset=preset;this.flies=[];this.food=[];this.brood=[];this.events=[];this.cut={}
  this.count={meals:0,eggs:0,mates:0,births:0,escapes:0,takeoffs:0,deaths:0,displays:0}
  this.enclosed=true;this.rimTouch=true
  this.serial=0;this.threat=null;this.lure=null;this.wind=0;this.windY=0;this.landmark=2.39996323*(seed%367);this.clamps={}
  this.addFly(-24,0,'M',0,preset==='garden'?.32:.82)
  if(preset==='garden'){
   this.addFood(-3,5);this.addFood(29,-13)
   this.addFly(13,9,'F',-2.4,.68)
  }
 }
 rand(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296}
 emit(kind,a,note){this.count[kind]++;this.events.unshift({time:this.t,id:a.id,kind,note});this.events.length=min(50,this.events.length)}
 addFood(x,y,amount=3.4,protein=.7,nutrition=1,sweetness=1){
  this.food.push({x,y,amount,initial:amount,r:5.8,protein,nutrition:clamp(nutrition),sweetness})
 }
 addWater(x,y,amount=3.4){
  this.food.push({x,y,amount,initial:amount,r:5.8,protein:0,nutrition:0,sweetness:0,pure:true,waterFraction:1})
 }
 addFly(x,y,sex,yaw=0,e=.64){
  const a={x,y,sex,id:++this.serial,yaw,z:0,e,mode:'search',brain:new Brain(sex),body:new Thorax(),panorama:imageBuffer(),elevation:new Float32Array(180),radius:new Float32Array(180),digest:gut(),endocrine:new Endocrine(e),turn:0,speed:0,vz:0,time:0,
   pair:0,partner:0,fertile:0,expanded:0,dist:0,foodIntake:0,life:0,alive:true,dust:.15,
   plume:sex==='F'?1:0,muscle:{song:0,grip:0,open:0,egg:0},gut:0,protein:0,mealRate:0,
   h:{insulin:clamp((e-.36)*2.2),akh:clamp((.77-e)*2.4),tyramine:clamp((e-.35)*2.3),dh31:0,sp:0,satiety:0,load:0}}
  a.command=a.brain.output(this.cut);this.flies.push(a);return a
 }
 loom(x,y){this.threat={x,y,start:this.t}}
 sense(a){
  const co=cos(a.yaw),si=sin(a.yaw)
  const s={left:0,right:0,social:0,sweet:0,edge:0,expansion:0,pixels:[],touch:0,sound:0,pressure:0,vibration:0,texture:0}
  panorama(s,a.yaw,this.landmark,this.wind,this.windY)
  const noseX=a.x+co*1.35,noseY=a.y+si*1.35
  if(a.odorL){
   s.odorL=a.odorL.fill(0);s.odorR=a.odorR.fill(0)
  }
  for(const f of this.food){
   if(f.pure||f.dry)continue
   const atmosphere=this.rig?.volatiles
   if((f.amount<=0||f.emit===false)&&!atmosphere)continue
   const dx=f.x-noseX,dy=f.y-noseY
   const conc=side=>traceOdor(dx+side*si*.47,dy-side*co*.47,a.z,this.wind,this.windY,this.t)
   const contact=a.physical?.arista
   const sample=point=>{
     const [x,y,z]=point
     if(!atmosphere)return traceOdor(f.x-x,f.y-y,z,this.wind,this.windY,this.t)
     const c=atmosphere.sample(f,point)
     return 2.5*c/(1+1.5*c)
   }
   const l=contact?sample(contact[0]):conc(1),r=contact?sample(contact[1]):conc(-1)
   if(f.profile&&s.odorL){
    for(let j=0;j<f.profile.length;j++){
     s.odorL[j]+=l*f.emission*f.profile[j]
     s.odorR[j]+=r*f.emission*f.profile[j]
    }
    // DM1 is the first channel of this particular DoOR extract.
    s.left+=l*f.emission*f.profile[0];s.right+=r*f.emission*f.profile[0]
   }else{s.left+=l;s.right+=r}
   const patch=clamp((f.r-hypot(dx,dy))/.4)*clamp(1-a.z/.28)
   s.sweet=max(s.sweet,patch*f.sweetness);s.texture=max(s.texture,patch)
  }
  oralSenses(a,s)
  const visible=new Set()
  s.elevation=a.elevation;s.radius=a.radius
  const image=(o,r,level)=>{
   const dx=o.x-a.x,dy=o.y-a.y
   const dist=hypot(dx,dy),theta=turn(Math.atan2(dy,dx)-a.yaw)
   if(dist<.001)return
   const vertical=level-(a.z+1.3)
   const elev=Math.atan2(vertical,dist)*180/PI
   const half=Math.asin(min(.97,r/hypot(dist,vertical)))
   const lo=Math.ceil((theta-half)*90/PI+89.5),hi=Math.floor((theta+half)*90/PI+89.5)
   for(let j=lo;j<=hi;j++){
    const i=(j+180)%180,deg=half*180/PI
    if(!visible.has(i)||deg>a.radius[i]){a.elevation[i]=elev;a.radius[i]=deg}
    visible.add(i)
   }
  }
  if(this.lure)image(this.lure,1.65,this.lure.z??1.65)
  for(const b of this.flies){
   if(b===a||!b.alive)continue
   const dist=hypot(a.x-b.x,a.y-b.y,a.z-b.z)
   if(dist<55)image(b,1.32,b.z+1.3)
   s.social+=b.plume*exp(-dist/11)
   s.sound+=b.muscle.song*exp(-dist/7)
   s.vibration+=b.muscle.song*exp(-dist/3)
   s.touch=max(s.touch,clamp((5-dist)/2))
  }
  s.pixels=[...visible]
  // Angular expansion and retinal centre of a looming shadow.
  let area=0
  if(this.threat){
   const l=this.threat, elapsed=this.t-l.start
   const radius=min(18,elapsed*90)
   area=2*Math.atan2(radius,4+hypot(a.x-l.x,a.y-l.y))
  }
  s.expansion=clamp((area-a.expanded)/(.08));a.expanded=area
  s.loomAngle=this.threat?turn(Math.atan2(this.threat.y-a.y,this.threat.x-a.x)-a.yaw):0
  const lateral=sin(s.loomAngle)
  s.expandL=s.expansion*(1+min(0,lateral))
  s.expandR=s.expansion*(1-max(0,lateral))
  const ray=offset=>{
   if(!this.enclosed)return Infinity
   const x=cos(a.yaw+offset),y=sin(a.yaw+offset)
   const halfX=this.bounds?.x??W,halfY=this.bounds?.y??H
   return min((Math.sign(x||1)*halfX-a.x)/(x||1e-9),(Math.sign(y||1)*halfY-a.y)/(y||1e-9))
  }
  if(this.rimTouch){
   s.bristleL=clamp(1-ray(.39)/.4);s.bristleR=clamp(1-ray(-.39)/.4)
  }
  const left=ray(.7),right=ray(-.7)
  const limit=11+.6*a.z
  s.wallL=clamp((limit-left)/6);s.wallR=clamp((limit-right)/6)
  s.front=clamp((limit-ray(0))/6)
  s.foot=clamp(1-a.z/.28)
  s.panorama=verticalImage(a.z,a.panorama)
  s.rotation=a.turn
  s.stroke=clamp(a.body.stroke);s.wingL=a.body.left;s.wingR=a.body.right
  s.pressure=Number(a.pair>0)
  s.dust=a.dust
  s.noise=this.rand()*2-1; s.diffuse=this.rand()*2-1
  return s
 }
 // Material balance and endocrine secretion. No body variable selects an action.
 secrete(a){
  a.endocrine.secrete(a,this.cut)
 }
 move(a,floor=0){
  const x=a.x,y=a.y
  a.body.step(a,a.command,this.cut,this.wind,floor,this.windY)
  if(this.enclosed&&abs(a.x)>W){a.x=clamp(a.x,-W,W);a.body.vx=0}
  if(this.enclosed&&abs(a.y)>H){a.y=clamp(a.y,-H,H);a.body.vy=0}
  a.dist+=hypot(a.x-x,a.y-y)
  this.finish(a)
 }
 finish(a){
  const {pump,wing,groom,grip,open,ovipositor}=a.command
  const m=a.muscle
  m.release=a.command.release;m.pump=pump;m.song=wing;m.groom=groom;m.open=open;m.grip=grip
  m.egg=mix(m.egg,ovipositor,.34)
  const accumulation=a.physical?.00075+.00002*min(a.speed,100):.02+.001*a.speed
  a.dust=clamp(a.dust+dt*(accumulation-.8*(a.physical?(this.cut.noWipe?0:a.physical.cleaning):groom)))
  this.expend(a)
 }
 expend(a){
  // Basal metabolism and activity-dependent expenditure.
  // Active walking adds up to 10% RMR, reference wing motion costs 6x RMR.
  const b=a.body
  const effort=clamp(.5*(b.left+b.right)*b.frequency/218,0,1.085)**3
  a.burn=a.thermal?a.thermal.metabolic/4.1:.0066*(1+.10*b.legWork+5*effort)
  if(a.thermal?.fluid) spend(a,dt*a.burn,dt)
  else a.e-=dt*a.burn
  a.life+=dt
  if(a.e<=0){a.e=0;die(this,a,'energy')}
 }
 interact(){
  const live=this.flies.filter(a=>a.alive&&!a.vital?.coma)
  for(const a of live){
   const m=a.muscle
   a.intake=0
   const f=this.food.find(f=>f.amount>0&&hypot(a.x+1.35*cos(a.yaw)-f.x,a.y+1.35*sin(a.yaw)-f.y)<f.r)
   const before=a.digest.sips
   ingest(a,this.rig?a.physical.mouth:a.z<.26?f:null)
   if(a.physical&&a.digest.sips>before)a.physical.lastSwallow=Math.round(this.t/dt)
   a.mealRate=mix(a.mealRate,a.intake,.19)
   const site=this.rig?a.physical.tail:[a.x,a.y,0]
   const substrate=this.rig?this.food.some(q=>!q.pure&&q.amount>0&&hypot(site[0]-q.x,site[1]-q.y)<q.r&&site[2]<.75):f&&a.z<.26
   if(substrate){
    if(m.egg>.65&&a.fertile){
      this.brood.push({x:site[0],y:site[1],age:0,stage:'egg',dead:false,pharynx:0,pump:0,nutrition:0})
      a.fertile=0
      if(a.thermal?.fluid) spend(a,.14,dt,true)
      else a.e=max(0,a.e-.14)
      this.emit('eggs',a,'果面产卵')
    }
   }
  }
  for(const a of live.filter(v=>v.pair)){
    const other=live.find(b=>b.id===a.partner)
    if(!other||!coupled(a,other)){
     detach(a)
     if(other)detach(other)
     continue
    }
    // Material transfer depends on neural contraction during physical
    // coupling. The subsequent dismount cannot synthesize sex peptide.
    const flux=dt*(a.command.transfer||0)*(this.rig?1/540:1)
    other.h.sp=clamp(other.h.sp+flux*1.24)
    other.fertile=clamp(other.fertile+flux*1.24)
    if(a.muscle.release>.55){
      for(const part of [a,other]){
        part.pair=0;part.partner=0;part.h.satiety=1
      }
    }
  }
  // Physical contact and motor contraction must coincide for pairing.
  for(const f of live.filter(a=>!a.pair&&a.muscle.open>.48)){
   const male=live.find(a=>a!==f&&!a.pair&&a.muscle.grip>.42&&coupled(a,f)&&(!this.rig||(a.physical.abdominal||f.physical.abdominal)&&a.physical.meet.has(this.flies.indexOf(f))))
   if(male){
     f.pair=male.pair=1;f.partner=male.id;male.partner=f.id;this.emit('mates',f,'双方配对')
   }
  }
  if(!this.rig)for(let i=0;i<live.length;i++)for(let j=0;j<i;j++){
   const a=live[i],b=live[j],dx=a.x-b.x,dy=a.y-b.y,r=hypot(dx,dy)
   if(r<2.6&&r>0&&abs(a.z-b.z)<1){
    const shift=(2.6-r)*.5/r
    a.x+=dx*shift;a.y+=dy*shift;b.x-=dx*shift;b.y-=dy*shift
   }
  }
  // A third body can separate a pair after contact resolution. Do not
  // carry a stale pressure signal into the next sensory update.
  for(const a of this.flies)if(a.pair){
   const b=live.find(f=>f.id===a.partner)
   if(!a.alive||!b||!coupled(a,b)){
    detach(a)
    if(b)detach(b)
   }
  }
 }
 // Read-only ethogram. Neither the controller nor physics reads these labels.
 observe(a){
  if(!a.alive||a.vital?.coma){a.mode=a.alive?'coma':'dead';return}
  const b=a.brain,old=a.mode
  const p=a.physical
  const flight=p?Number(p.airborne):clamp(a.z)
  const motion=p?p.travel:a.speed
  const song=p?p.display:b.songMotor
  const states={dead:100*Number(!a.alive),mate:9*Number(a.pair>0),escape:b.alarm*6,
    lay:b.eject*5,eat:a.mealRate*12,sing:song*6,groom:p?max(p.cleaning,a.notum?.sweep??0)*3:b.grooming*3,
    airtrack:b.goal*flight*3,fly:flight*2,odor:b.food,pursue:b.goal,
    search:.48*clamp(motion*.25),rest:.18}
  if(p){
    p.scores??={}
    for(const [key,value]of Object.entries(states))states[key]=p.scores[key]=mix(p.scores[key]||0,value,key==='escape'?.014:.068)
    states[old]+=.065
  }
  a.mode=Object.keys(states).reduce((x,y)=>states[x]>=states[y]?x:y)
  a.time=a.mode===old?a.time+dt:0
  for(const [key,val,thr,event,text] of [
    ['flying',p?+p.flights.sustained:a.z,.5,'takeoffs','起飞'],['eating',a.mealRate,.06,'meals',p?'摄入速率超过 0.06':'吞咽摄入'],
    ['singing',song,.2,'displays','单翅求偶'],['escaping',b.alarm,.32,'escapes','逼近反射']]){
    if(val>thr&&!a[key])this.emit(event,a,text)
    a[key]=val>thr
  }
 }
 step(){
  if(this.drift)this.lure=this.drift(this.t)
  this.t+=dt
  if(this.threat&&this.t-this.threat.start>.36)this.threat=null
  this.rig?.before()
  for(const a of this.flies)if(a.alive){
    this.secrete(a)
    const s=this.sense(a)
    this.rig?.sense(a,s)
    if(a.vital?.coma)continue
    a.command=a.brain.update(s,{...a.h,...this.clamps},this.cut)
  }
  if(this.rig)this.rig.advance()
  else for(const a of this.flies)if(a.alive)this.move(a)
  this.interact()
  for(const a of this.flies)this.observe(a)
  for(const e of this.brood){
    if(e.dead)continue
    const slow=this.rig
    const day=86400
    const speed=slow?clamp(2**((this.rig.air.temperature-25)/7),.21,1.4):1
    e.age+=dt*speed
    const hatch=slow?day:4, pupa=slow?day*5:13, emergence=slow?day*9.5:19
    if(e.age>hatch&&e.age<pupa){
      e.stage='larva'
      const f=this.food.find(f=>f.amount>.001&&hypot(e.x-f.x,e.y-f.y)<f.r+2)
      const intake=larvalPump(e,Number(Boolean(f)),this.cut)*(slow?.000003*speed:.018)*dt
      if(f){const amount=min(f.amount,intake);f.amount-=amount;e.nutrition+=amount}
      if(e.age>hatch+(slow?day*.2:1)&&e.nutrition<(slow?.0000002:.008)*(e.age-hatch))e.dead=true
    }else if(e.age>=pupa)e.stage='pupa'
    if(e.age>emergence&&!e.dead&&this.flies.filter(a=>a.alive).length<8){
      const a=this.addFly(e.x,e.y,this.rand()<.5?'M':'F',this.rand()*2*PI)
      this.rig?.grow()
      e.dead=true;this.emit('births',a,'新成虫羽化')
    }
  }
 }
}
