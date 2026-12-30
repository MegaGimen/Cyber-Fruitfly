import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=f=>import(pathToFileURL(resolve(f+'.mjs')))
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {attachPlatform}=await load('thirst_circuit/platform')
const {diskLab}=await load('radial/disk')
const {saveCandidate,restoreCandidate}=await load('thirst_circuit/checkpoint')
const mean=a=>a.reduce((u,v)=>u+v,0)/a.length
const data={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),script:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),runs:[]}
for(const height of [19,0]){
 const factory=()=>{
  const cfg=diskLab({rv:20})
  cfg.limits={x:52,y:32,z:38}
  const w=new CandidateRoom(cfg)
  if(height>0)attachPlatform(w,height)
  return {w}
 }
 const start=factory()
 while(start.w.ms<2710)start.w.step()
 const snap=saveCandidate(start,'window')
 for (const duration of [270,0,4290]){
  const {w}=restoreCandidate(snap,factory,'window')
  const a=w.flies[0],f=a.brain.wings,q=a.thirstCandidate.wingPower
  const r={height,duration,firstSupport:null,firstQuiet:null,supportedMs:0,frames:[]}
  while(w.ms<7000){
    if(w.ms<2710+duration)w.cut.tdtWing=true
    else delete w.cut.tdtWing
    w.step()
    if(a.physical.support){r.firstSupport??=w.ms;r.supportedMs+=10}
    if(a.body.stroke<0.01)r.firstQuiet??=w.ms
    if([2720,2800,2980,3000,3100,3330,3600,4000,5000,7000].includes(w.ms))
     r.frames.push({ms:w.ms,cut:!!w.cut.tdtWing,z:a.z,support:!!a.physical.support,wingCS:mean(q.wingCS),upper:mean(a.brain.environment.flight.upper),raiseAtPower:mean(q.raiseAtPower),ifm:mean(f.ifm),stroke:a.body.stroke})
  }
  data.runs.push(r)
  writeFileSync(process.argv[2],JSON.stringify(data,null,2)+'\n')
  console.log(height,duration,r.firstSupport,r.firstQuiet,r.frames.at(-1).stroke)
  globalThis.gc?.()
 }
}
