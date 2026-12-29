// Passive observation of a freely moving pair. A residual grasp trace or
// nonzero distance-based touch is deliberately kept distinct from actual
// leg/cuticle intersections. No observer is consulted by the controller.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [root,out,scene='orchard',count='1400',intervention='']=process.argv.slice(2)
const cut=Object.fromEntries(intervention.split(',').filter(Boolean).map(v=>[v,true]))
assert.ok(root&&out&&!existsSync(out)&&Number.isInteger(+count)&&+count>0)
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const get=k=>import(pathToFileURL(resolve(root,k)))
const {CandidateRoom}=await get('thirst_circuit/candidate.mjs')
const {prepare}=await get('integrated/room_catalog.mjs')
const db=JSON.parse(readFileSync(resolve(root,'thirst_circuit/social.json')))
const {max,min,abs,cos,sin,hypot,atan2}=Math
const peak=x=>x.reduce((a,b)=>max(a,b),0)
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
const subset=(v,slots)=>slots.reduce((a,j)=>a+v[j],0)/slots.length
const groups={}
for(const [k,id] of db.groups.pc.entries())(groups[db.cells[id][1]]??=[]).push(k)
// Geometric encounter control after Ohashi et al., Scientific Reports
// 2023. Our standard world has rectangular walls. The male stays intact,
// no sound is played, and the chamber supplies no contact or motion cues.
const small=scene==='shallow'||scene==='shallowAdult'
const older=scene==='adultOpen'||scene==='shallowAdult'
const initial=prepare(small||older?'court':scene)
if(small)initial.limits={x:7.5,y:7.5,z:3}
if(older)for(const a of initial.flies)a.age=6*86400
const w=new CandidateRoom(initial,{cut})
if(small)assert.deepEqual(w.limits,initial.limits)
if(older)assert.ok(w.flies.every(f=>f.age===6*86400))
const male=w.flies.find(a=>a.sex==='M'),female=w.flies.find(a=>a.sex==='F')
assert.ok(male&&female&&w.flies.length===2&&male.thirstCandidate.court&&female.brain.banc)
const {seal,comb}=w.links[0],z=male.thirstCandidate.court,e=male.reproductive.engagement
const s=male.stimulus,b=male.brain,h=male.thirstCandidate
const f=female.brain.banc
const sha=()=>createHash('sha256')
const dat={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  scene,cut,count:+count,complete:false,scope:'Exposure at the beginning and movement at the end of each 10 ms step. Leg/cuticle contact requires actual recorded geometry. Tumbling, contact, odor and central activation are separately observed. A close opportunity describes geometry at full possible flexion and never changes the animal.',
  layout:{limits:{...w.limits},age:w.flies.map(f=>f.age),initial:initial.flies,source:small||older?'court':scene},
  first:{},durationMS:{},peaks:{},when:{},events:[],samples:[],footByLegMS:[0,0,0,0,0,0],maxBalance:0,pcGroups:{},chemCells:{},registration:{},
  totalAsp:[0,0],initial:{received:female.reproductive.tract.spermReceived,stored:female.reproductive.tract.stored}}
assert.ok(!dat.gitDirty)
const keyTags=new Map()
for(const [j,id] of db.groups.tarsal.entries()){
 const tag=db.cells[id][1]
 if(!keyTags.has(tag))keyTags.set(tag,[])
 keyTags.get(tag).push([j,id])
}
const full=sha(),tracking=sha()
const trig=(key,yes)=>{
  if(!yes)return
  dat.durationMS[key]=(dat.durationMS[key]??0)+10
  dat.first[key]??=w.ms
}
function save(){
 writeFileSync(out+'.part',JSON.stringify(dat,null,2)+'\n')
 renameSync(out+'.part',out)
}
let lastMask=0
for(let k=1;k<=+count;k++){
 const dx=female.x-male.x,dy=female.y-male.y,dz=female.z-male.z
 const d=hypot(dx,dy,dz)
 const bearing=atan2(cos(male.yaw)*dy-sin(male.yaw)*dx,cos(male.yaw)*dx+sin(male.yaw)*dy)
 w.step()
 if(small)assert.ok(w.flies.every(a=>Math.abs(a.x)<=w.limits.x && Math.abs(a.y)<=w.limits.y && a.z<=w.limits.z))
 const sites=s.sites.filter(x=>x.donor===female.id)
 const active=new Set(sites.map(t=>t.leg))
 for(const i of active)dat.footByLegMS[i]+=10
 const atFront=active.has(0)||active.has(1)
 const turn=hypot(female.x-male.x,female.y-male.y,female.z-male.z)
 const cx=cos(female.yaw),cy=sin(female.yaw)
 const rx=female.x-male.x-1.16*cx,ry=female.y-male.y-1.16*cy
 const dirX=cos(male.yaw),dirY=sin(male.yaw)
 // Closest possible abdominal tip along the original range, an upper
 // bound on reachability. It must never be inserted into the world.
 const reach=max(-1.08,min(.72,rx*dirX+ry*dirY))
 const reachable=hypot(rx-reach*dirX,ry-reach*dirY,male.z-female.z)
 const form=seal.align>.58+.27*.45 && seal.close>.85+.63*.60 &&
   min(1,max(0,(2.46-turn)/.49))*min(1,max(0,1-abs(seal.height)/.42))>.35 &&
   male.physical.support&&female.physical.support
 const canTouch=form&&reachable<.56-.15*.24
 const now={
   ms:w.ms,distance:d,bearing,axis:seal.close,side:seal.lateral,align:seal.align,height:seal.height,
   potentialGap:reachable,actualGap:seal.separation,legacyTouch:s.touch,sites:sites.length,
   fore:+atFront,tasteLigand:peak(s.hd),seven:peak(s.ppkSeven),comb:comb.grasp,
   tap:peak(e.terminal.foreForce),lips:peak(e.terminal.lipHits),pressure:e.pressure,
   VA1v:mean(z.va),LC:peak(z.lc),tarsal:peak(z.tarsal),PPN1:mean(z.ppn),
   vAB3:mean(z.vab),mAL:mean(z.mal),P1:b.P1,maxPC:peak(z.pc),current:peak(z.work.pc),
   modulation:z.modulation,tyr:b.tyrR,DA:b.dopamine,maturity:male.maturation.inhibition,
   filter:male.reproductive.filter.inhibition,pip:b.pip,pc16:mean(e.pc),
   aspCurrent:peak(e.terminal.asp),aSP22:e.terminal.events[0]+e.terminal.events[1],
   curl:e.curl,clasp:seal.clasp,emitted:male.muscle.song,received:female.thirstCandidate.hearing.power,
   vpoEN:mean(f.vpoEN),vpoDN:mean(f.vpo),opening:female.reproductive.valve.open,locked:+!!seal.engaged,
   sperm:female.reproductive.tract.spermReceived,
 }
 const vals=Object.values(now)
 if(!vals.every(Number.isFinite))throw Error('Invalid '+Object.keys(now).filter(key=>!Number.isFinite(now[key])))
 dat.columns??=Object.keys(now)
 for(const [type,slots] of Object.entries(groups)){
   const part=dat.pcGroups[type]??={n:slots.length,meanPeak:0,singlePeak:0,peakAt:0,maxCurrent:0,minCurrent:0}
   const avg=subset(z.pc,slots)
   if(avg>part.meanPeak){part.meanPeak=avg;part.peakAt=w.ms}
   for(const i of slots){
     part.singlePeak=max(part.singlePeak,z.pc[i])
     part.minCurrent=min(part.minCurrent,z.work.pc[i])
     part.maxCurrent=max(part.maxCurrent,z.work.pc[i])
   }
 }
 for(const [type,slots] of keyTags){
  const u=dat.chemCells[type]??={n:slots.length,events:0,peak:0}
  for(const [slot,i] of slots){
    u.events+=male.rival.core.spikes[i]
    u.peak=max(u.peak,z.tarsal[slot])
  }
 }
 for(let j=0;j<2;j++)dat.totalAsp[j]+=e.terminal.events[j]
 dat.maxBalance=max(dat.maxBalance,w.maxError)
 for(const [key,val] of Object.entries(now))if(val>(dat.peaks[key]??-Infinity)){
   dat.peaks[key]=val;dat.when[key]=w.ms
 }
 trig('legacyTouch',s.touch>0)
 trig('distanceEnvelope',d<3)
 trig('farResidual',s.touch>0&&d>=3&&!sites.length)
 trig('anyLeg',sites.length)
 trig('frontLeg',atFront)
 trig('actualLips',now.lips>0)
 trig('exposure',now.tasteLigand>0)
 trig('orientationAndSupport',form)
 trig('reachableAtAnyFlexion',canTouch)
 trig('clasp',seal.clasp>.56)
 trig('opening',now.opening>.46)
 trig('engaged',seal.engaged)
 const mask=(+!!sites.length)|(+!!atFront<<1)|(+!!canTouch<<2)|(+!!now.locked<<3)
 if(mask!==lastMask||now.aSP22>0){
   dat.events.push({ms:w.ms,mask,sample:vals.map(v=>+v.toPrecision(9))})
   lastMask=mask
 }
 if(k===1||k%20===0||k===+count)dat.samples.push(vals.map(v=>+v.toPrecision(8)))
 full.update(JSON.stringify(vals))
 tracking.update(JSON.stringify([male.x,male.y,male.z,male.yaw,female.x,female.y,female.z,female.yaw,seal.clasp,seal.separation,seal.engaged]))
 if(k%1000===0){save();console.log(k,dat.durationMS.anyLeg,dat.totalAsp,dat.peaks.P1,dat.peaks.clasp)}
}
dat.digest=full.digest('hex')
dat.tracking=tracking.digest('hex')
dat.complete=true
dat.checks={current:clean()&&git('rev-parse','HEAD')===dat.gitHead,clock:w.ms===+count*10,
  noInitialSperm:dat.initial.received===0&&dat.initial.stored===0,balance:dat.maxBalance<1e-5,
  contact:(dat.durationMS.exposure??0)<=(dat.durationMS.anyLeg??0)}
dat.integrity=Object.values(dat.checks).every(Boolean)
save()
console.log(dat.durationMS,dat.totalAsp,dat.checks)
if(!dat.integrity)process.exitCode=1
