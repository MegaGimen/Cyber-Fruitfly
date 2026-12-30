import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load = p => import(pathToFileURL(resolve(p)))
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const orig=CandidateRoom.prototype.step
const out={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 harness:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
 court:{steps:0,nearMs:0,sitesMs:0,frontLegMs:0,songMotorMs:0,emissionPositiveMs:0,emissionAbovePointOneMs:0,peakEmission:0,peakClasp:0,engagedMs:0,peakSignal:0}}
const dump=()=>writeFileSync(process.argv[3],JSON.stringify(out,null,2)+'\n')
CandidateRoom.prototype.step=function(...args){
 const link=this.links[0],q=out.court
 if(link&&!q.steps){
   const {male:m,female:f}=link
   q.initial={sperm:f.reproductive.tract.spermReceived,stored:f.reproductive.tract.stored,ejected:m.reproductive.store.ejected,
   linkOnWorld: 'link' in this,transfersInMaleStats:'transfers' in m.stats,hasMaleTract:!!m.reproductive.tract}
 }
 if(this.flies.length===1&&this.brood.some(b=>b.stage===5)&&!out.child){
   const b=this.brood.find(b=>b.stage===5),a=this.flies[0]
   out.child={firstMs:this.ms,stage:b.stage,history:b.history,mother:b.mother,id:a.id,sex:a.sex}
 }
 const result=orig.apply(this,args)
 if(link){
  const {male:m,female:f,seal}=link
  q.steps++
  if(Math.hypot(m.x-f.x,m.y-f.y,m.z-f.z)<3)q.nearMs+=10
  const sites=m.stimulus.sites.filter(s=>s.donor===f.id)
  if(sites.length)q.sitesMs+=10
  if(sites.some(s=>s.leg===0||s.leg===1))q.frontLegMs+=10
  if(m.brain.songMotor>.1)q.songMotorMs+=10
  if(m.muscle.song>0)q.emissionPositiveMs+=10
  if(m.muscle.song>.1)q.emissionAbovePointOneMs+=10
  q.peakEmission=Math.max(q.peakEmission,m.muscle.song)
  q.peakClasp=Math.max(q.peakClasp,seal.clasp)
  q.peakSignal=Math.max(q.peakSignal,f.thirstCandidate.hearing.power)
  if(seal.engaged)q.engagedMs+=10
  q.final={sperm:f.reproductive.tract.spermReceived,stored:f.reproductive.tract.stored,ejected:m.reproductive.store.ejected,events:seal.events.length}
  if(!(q.steps%1000))dump()
 }
 if(this.flies.length===1 && this.deposited && !out.egg)out.egg={ms:this.ms,stage:this.brood[0].stage,mother:this.brood[0].mother,motherId:this.flies[0].id}
 if(out.child)out.child.lastMs=this.ms
 return result
}
await load('audit/lineage_probe.mjs')
dump()
