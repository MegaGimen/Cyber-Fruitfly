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
 for(const key of ['raiseToPower']){
  const {w}=restoreCandidate(snap,factory,'precontact')
  if(key!=='control')w.cut[key]=true
  const a=w.flies[0],z=a.thirstCandidate.wingPower,f=a.brain.wings
  const result={cutAt:w.ms,supportMs:0,firstSupport:null,firstQuiet:null,frames:[]}
  while(w.ms<7000){
   w.step()
   if(a.physical.support){result.supportMs+=10; result.firstSupport??=w.ms}
   if(a.body.stroke<.01)result.firstQuiet??=w.ms
   if([2720,2800,2910,3000,3200,3600,4800,5000,5500,6000,6500,7000].includes(w.ms)){
    result.frames.push({ms:w.ms,stepSupport:a.physical.support,stageImpulse:a.mech.stage.impulse,z:a.z,
     stroke:a.body.stroke,wingCS:mean(z.wingCS),moon:mean(f.moon),raw:mean(z.u.ifm),feedback:mean(z.feedback.u.ifm),
     raise:mean(z.raiseAtPower),motorInput:mean(f.buf.ifm),ifm:mean(f.ifm),outgoing:mean(z.wingInhibition.outgoing)})
   }
  }
  store(key,result)
 }
}
perch()
