import {readFileSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const load = p => import(pathToFileURL(resolve(p+'.mjs')))
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {prepare}=await load('integrated/scenes')
const {diskLab}=await load('radial/disk')
const {attachPlatform}=await load('thirst_circuit/platform')
const {saveCandidate,restoreCandidate}=await load('thirst_circuit/checkpoint')
const {mealNL}=await load('endocrine/hydration')
const out={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 harness:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex')}
function store(k,v){
 out[k]=v
 writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n')
 console.log(k,JSON.stringify(v).slice(0,180))
 globalThis.gc?.()
}
function pool(){
 const w=new CandidateRoom(prepare('pool')),a=w.flies[0],frames=[]
 for(let i=0;i<75;i++){
  w.step()
  if(w.ms>=550&&w.ms<=620){
   const j=a.jaw.last
   assert.ok(Number.isFinite(j.at)&&Number.isFinite(j.low))
   frames.push({ms:w.ms,poseAt:j.at,lipLowMm:j.low,hit:[...j.hit],physLip:Math.max(...a.stimulus.lipTouch),poseHinge:j.pose.hinge,afterHinge:a.brain.mouth.hinge})
  }
 }
 return frames
}
store('pool',pool())
const mean=arr=>arr.reduce((sum,v)=>sum+v,0)/arr.length
function factory(){
 const cfg=diskLab({rv:20});cfg.limits={x:52,y:32,z:38}
 const w=new CandidateRoom(cfg)
 attachPlatform(w,19)
 return {w}
}
function perch(){
 const start=factory()
 while(start.w.ms<2710)start.w.step()
 const snap=saveCandidate(start,'precontact')
 for(const key of ['control','wingCS','raiseToPower','moon','noWingGABA']){
  const {w}=restoreCandidate(snap,factory,'precontact')
  if(key!=='control')w.cut[key]=true
  const a=w.flies[0],z=a.thirstCandidate.wingPower,f=a.brain.wings
  const result={cutAt:w.ms,supportMs:0,firstSupport:null,firstQuiet:null,frames:[]}
  while(w.ms<4800){
   w.step()
   if(a.physical.support){result.supportMs+=10; result.firstSupport??=w.ms}
   if(a.body.stroke<.01)result.firstQuiet??=w.ms
   if([2720,2800,2910,3000,3200,3600,4800].includes(w.ms)){
    result.frames.push({ms:w.ms,stepSupport:a.physical.support,stageImpulse:a.mech.stage.impulse,z:a.z,
     stroke:a.body.stroke,wingCS:mean(z.wingCS),moon:mean(f.moon),raw:mean(z.u.ifm),feedback:mean(z.feedback.u.ifm),
     raise:mean(z.raiseAtPower),motorInput:mean(f.buf.ifm),ifm:mean(f.ifm),outgoing:mean(z.wingInhibition.outgoing)})
   }
  }
  store(key,result)
 }
}
perch()
function allWater(){
 const cfg=prepare('thirstSolo');cfg.seed=4119
 for(const f of cfg.food){f.water=true;delete f.molarity;f.protein=0;f.aroma=0}
 const w=new CandidateRoom(cfg),a=w.flies[0]
 assert.ok(w.food.length===3&&w.food.every(f=>f.pure&&f.sweetness===0&&f.aroma===0&&f.protein===0))
 const before=w.food.map(f=>f.amount)
 let wetMs=0,firstMs=null
 for(let i=0;i<6000;i++){
  w.step()
  if(Math.max(...a.stimulus.lipTouch)>0)wetMs+=10
  if(a.stats.waterNL>0)firstMs??=w.ms
 }
 const draw=w.food.map((f,i)=>(before[i]-f.amount)*mealNL)
 assert.ok(Math.abs(draw.reduce((x,y)=>x+y,0)-a.stats.waterNL-a.digest.volume*mealNL)<1e-6)
 return {ms:w.ms,waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,wetMs,firstMs,draw}
}
store('allWater',allWater())
