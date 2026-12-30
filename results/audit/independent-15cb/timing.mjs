import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const load = f => import(pathToFileURL(resolve(f + '.mjs')))
const { CandidateRoom, ppk28Response } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/scenes')
const {saveCandidate,restoreCandidate}=await load("thirst_circuit/checkpoint")
const {placeMouth,parameters}=await load('labella/placement')
const {contacts}=await load('labella/wet')
const world=()=>({w:new CandidateRoom(prepare('pool'))})
const base=world()
while(base.w.ms<500)base.w.step()
const snap=saveCandidate(base,'check-500')
const results={}
for(const key of ['intact','noPharynxCollaterals']){
 const {w}=restoreCandidate(snap,world,'check-500'),a=w.flies[0]
 if(key!=='intact')w.cut[key]=true
 const ref=a.jaw.last.pose, saved=parameters(ref)
 const rows=[],events=[]
 let prev=true
 while(w.ms<1550){
  w.step()
  const last=a.jaw.last
  if(!last)continue
  const p=last.pose, ang=parameters(p)
  const probe=(fields)=>{
   const frozen={...ang}
   for(const field of fields)frozen[field]=saved[field]
   return contacts(placeMouth(p,undefined,frozen),w.food).includes(0)
  }
  const wet=last.hit.includes(0)
  assert.equal(probe([]),wet)
  if(wet!==prev){events.push([w.ms,wet]);prev=wet}
  if(w.ms>=560&&w.ms<=650 || events.at(-1)?.[0]===w.ms || w.ms===1460){
   rows.push({step:w.ms,poseAt:last.at,wet,lipLow:last.low,hingeInPose:p.hinge,hingeAfter:a.brain.mouth.hinge,
    x:a.x,y:a.y,speed:a.speed,water:a.stats.waterNL,
    priorHaustellum:probe(['haustellum']),priorProximal:probe(['head','rostrum']),priorAllAngles:probe(Object.keys(saved))})
  }
 }
 results[key]={events,rows}
}
const out={gitHead:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harness:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),results}
writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n')
