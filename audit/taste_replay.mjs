// Compare organ-specific sensory recordings in one freely moving subject.
// Restore the SAME checkpoint per arm and retain all body and environmental
// dynamics. The masks change the recording length used at the receptor.
// No target, position or amount is sent to the controller by this audit.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const [repo,dir,kind,until,out]=process.argv.slice(2)
const treatments={long:{},short:{shortL4:true},shortFoot:{shortTarsal:true},
  shortLip:{shortLabellar:true},restore:{}}
assert.ok(Object.hasOwn(treatments,kind) && out && !existsSync(out))
const file=k=>readFileSync(join(dir,k))
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const mod=k=>import(pathToFileURL(resolve(repo,k)))
const digest=()=>createHash('sha256')
const sha=b=>digest().update(b).digest('hex')
const h=JSON.parse(file('state.json')), bytes=file(h.name), end=Number(until)*1000
const {scene}=await mod('survival3/layout.mjs')
const {CandidateRoom}=await mod('thirst_circuit/candidate.mjs')
const {restoreCandidate}=await mod('thirst_circuit/checkpoint.mjs')
const head=git('rev-parse','HEAD')
assert.ok(clean() && git('rev-parse',h.gitHead)===head)
const {w}=restoreCandidate(bytes,()=>({w:new CandidateRoom(scene(1,1,h.mode)),meta:{}}),h.tag)
assert.ok(w.ms===h.ms && h.mode==='normal' && w.flies.length===1 && end>w.ms && end%10===0)
const a=w.flies[0], c=a.thirstCandidate.circuit, t=c.gustation
const mean=key=>{
  const ids=c.g.byType.get(key)
  return ids.reduce((sum,j)=>sum+c.v[j],0)/ids.length
}
const max=v=>Math.max(...v)
const quantities=()=>({
  ms:w.ms,x:a.x,y:a.y,z:a.z,yaw:a.yaw,
  distalMM:max(a.stimulus.distalMM),fourthMM:max(a.stimulus.fourthMM),
  lips:max(a.stimulus.lipTouch),oralMM:max(a.stimulus.sweetLipsMM),
  front:t.tarsal[0]+t.tarsal[1],mid:t.tarsal[2]+t.tarsal[3],hind:t.tarsal[4]+t.tarsal[5],
  lipTaste:max(t.sweet),LgAG2:mean('LgAG2'),LgLG4:mean('LgLG4'),GNG143:mean('GNG143'),
  DNge173:mean('DNge173'),GNG108:mean('GNG108'),MN9:c.mn9,
  opening:a.brain.mouth.open,labL:c.labL,labR:c.labR,
  valve:+!!a.jaw.last?.valve,source:a.jaw.last?.index??-1,
  sourceNL:a.stats.intakeBySource.reduce((u,v)=>u+v,0),foodNL:a.stats.foodNL,
  waterNL:a.stats.waterNL,oralNL:a.digest.volume*150,cropNL:a.digest.crop*150,
  overflowNL:a.thermal.fluid.overflow,energy:a.e,water:a.thermal.water,
  DSK:a.h.dsk,
})
const initial=quantities()
const stock=()=>w.food.map(x=>x.amount*150)
const r={gitHead:head,gitDirty:false,complete:false,harness:sha(readFileSync(new URL(import.meta.url))),
  input:sha(bytes),kind,mask:treatments[kind],start:h.ms,end,initial,
  scope:'Organ-specific sensory time courses, identical checkpoint, unrestricted body and consumption. Sampled values at 100 ms and at every change of foot, lip, or outlet state. The digest covers observed physical and neural data at 10 ms.',
  stocks:stock(),padAges:[...t.adapt],lipAges:[...t.lipAdapt],fields:Object.keys(initial),samples:[],events:[],
  lastDraw:null,lastSwallow:null,lastLip:null,lastFoot:null,maxBalance:0,maxSource:0,mismatches:0,errors:0}
const save=()=>{writeFileSync(out+'.part',JSON.stringify(r,null,2)+'\n');renameSync(out+'.part',out)}
assert.ok(Math.max(...r.padAges,...r.lipAges,...t.fourthAdapt)<6.5,'Start before long response is used')
Object.assign(w.cut,r.mask)
const whole=digest()
let prev=initial
const key=v=>[+(v.distalMM>0),+(v.fourthMM>0),+(v.lips>0),v.valve,v.source].join(',')
const startStock=r.stocks.reduce((a,b)=>a+b,0)
let since=[]
while(w.ms<end && a.alive){
  const previous=[...a.stats.intakeBySource]
  w.step()
  const v=quantities()
  const row=Object.values(v)
  assert.ok(row.every(Number.isFinite))
  const span=v.sourceNL-initial.sourceNL
  const swallowed=v.foodNL-initial.foodNL+v.waterNL-initial.waterNL
  r.maxBalance=Math.max(w.maxError,r.maxBalance,Math.abs(span-swallowed-v.oralNL+initial.oralNL))
  r.maxSource=Math.max(r.maxSource,Math.abs(startStock-stock().reduce((a,b)=>a+b,0)-span))
  if(v.sourceNL-prev.sourceNL>1e-9){
    r.lastDraw=w.ms
    if(v.lips<=0||!v.valve||v.source<0||!(a.stats.intakeBySource[v.source]>previous[v.source]))r.mismatches++
  }
  if(v.foodNL-prev.foodNL>1e-9)r.lastSwallow=w.ms
  if(v.lips>0)r.lastLip=w.ms
  if(v.distalMM>0||v.fourthMM>0)r.lastFoot=w.ms
  whole.update(JSON.stringify(row))
  const sample=row.map(x=>+x.toFixed(9))
  if(key(v)!==key(prev)){
    r.events.push([w.ms,key(prev),key(v)])
    for(const p of since)if((r.samples.at(-1)?.[0]??0)<p[0])r.samples.push(p)
  }
  since.push(sample)
  if(since.length>5)since.shift()
  if(w.ms%100===0||w.ms-(r.events.at(-1)?.[0]??-1000)<=50)r.samples.push(sample)
  prev=v
  if(w.ms%5000===0){console.log(kind,w.ms,v.foodNL,v.MN9,v.lips,v.distalMM);save()}
}
r.final=prev
r.remaining=stock()
r.digest=whole.digest('hex')
r.checks={clock:w.ms===end, source:r.mismatches===0 && r.maxSource<1e-6,
  mass:r.maxBalance<1e-5,version:clean()&&git('rev-parse','HEAD')===head}
r.integrity=Object.values(r.checks).every(Boolean)
r.complete=true
save()
console.log('end',kind,r.lastDraw,r.lastSwallow,r.final.foodNL,r.checks)
if(!r.integrity)process.exitCode=1
