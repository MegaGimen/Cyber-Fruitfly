// Restore a continuous individual. Observe the *same* unmodified world
// through a free encounter before doing time-matched, acute neural cuts.
// Neither the clock nor the label of the water source enters the animal.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const [repo,folder,from,until,out]=process.argv.slice(2)
const at=Number(from)*1000, stop=Number(until)*1000
const file=k=>readFileSync(join(folder,k))
const h=JSON.parse(file('state.json')), bin=file(h.name)
assert.ok(out&&!existsSync(out)&&at>=h.ms&&stop>at&&at%10===0&&stop%10===0)
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const mod=k=>import(pathToFileURL(resolve(repo,k)))
const hash=()=>createHash('sha256'), sha=b=>hash().update(b).digest('hex')
const head=git('rev-parse','HEAD')
assert.ok(clean() && git('rev-parse',h.gitHead)===head && h.mode==='normal')
const {scene}=await mod('survival3/layout.mjs')
const {CandidateRoom}=await mod('thirst_circuit/candidate.mjs')
const {restoreCandidate,saveCandidate}=await mod('thirst_circuit/checkpoint.mjs')
const {internalState}=await mod('endocrine/hydration.mjs')
const make=()=>({w:new CandidateRoom(scene(1,1,h.mode)),meta:{}})
const load=bytes=>restoreCandidate(bytes,make,h.tag)
const meta={gitHead:head,gitDirty:false,complete:false,input:sha(bin),harness:sha(readFileSync(new URL(import.meta.url))),
  scope:'Unforced free movement, at and stop in ms. Branches use the identical prior meal and state. Physical water exposure and neural transmission are separate. Acute removals are not targeted postures or choices.',
  startMs:h.ms,at,stop,arms:{},checks:{}}
const save=()=>{writeFileSync(out+'.part',JSON.stringify(meta,null,2)+'\n');renameSync(out+'.part',out)}
const max=x=>Math.max(...x)
function snapshot(w) {
  const a=w.flies[0], c=a.thirstCandidate.circuit, t=c.gustation, s=a.stimulus
  const mean=k=>{const v=c.g.byType.get(k);return v.reduce((r,j)=>r+c.v[j],0)/v.length}
  const phys=internalState(a.thermal,a.h.akh,w.cut)
  return {ms:w.ms,x:a.x,y:a.y,z:a.z,yaw:a.yaw,water:a.thermal.water,dry:phys.dry,delta:phys.delta,
    energy:a.e,akh:a.h.akh,glucose:a.endocrine.glucose,insulin:a.h.insulin,dsk:a.h.dsk,
    cropNL:a.digest.crop*150,gutNL:a.thermal.fluid.gut,oralNL:a.digest.volume*150,overflowNL:a.thermal.fluid.overflow,
    waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,drawNL:a.stats.intakeBySource.reduce((s,n)=>s+n,0),
    footWater:max(s.waterPads),lipWater:max(s.waterLips),lipTouch:max(s.lipTouch),
    wetDrive:max(t.water),oralSugar:max(t.sweet),footSugar:max(t.tarsal),
    ISN:mean('ISN'),BiT:mean('PRW004'),RA:mean('PRW075'),IPC:mean('IPC'),LB3a:mean('LB3a'),
    GNG228:mean('GNG228'),DNge173:mean('DNge173'),GNG108:mean('GNG108'),
    MN9:c.mn9,open:a.brain.mouth.open,left:c.labL,right:c.labR,
    jaw:+!!a.jaw.last?.valve,source:a.jaw.last?.index??-1}
}
function measure(w,end,cut,period) {
  const a=w.flies[0]
  const sum=hash(), start=snapshot(w)
  meta.fields??=Object.keys(start)
  const arm={cut,start,frames:[],firstFoot:null,firstLip:null,firstDraw:null,lastDraw:null,firstWater:null,lastWater:null,
    waterDrawNL:0,mismatch:0,balance:0,stockError:0,peaks:{}}
  const stock=w.food.map(x=>x.amount*150)
  let b=start
  Object.assign(w.cut,cut)
  while(w.ms<end&&a.alive){
    const old=[...a.stats.intakeBySource]
    w.step()
    const z=snapshot(w),r=Object.values(z)
    assert.ok(r.every(Number.isFinite))
    sum.update(JSON.stringify(r))
    if(z.footWater>0)arm.firstFoot??=z.ms
    if(z.lipWater>0)arm.firstLip??=z.ms
    if(z.waterNL>b.waterNL+1e-10){arm.firstWater??=z.ms;arm.lastWater=z.ms}
    for(let j=0;j<w.food.length;j++){
      const amount=a.stats.intakeBySource[j]-old[j]
      if(amount<=1e-10)continue
      if(!z.jaw||!z.lipTouch||z.source!==j)arm.mismatch++
      if(w.food[j].pure){arm.firstDraw??=z.ms;arm.lastDraw=z.ms;arm.waterDrawNL+=amount}
    }
    const total=z.drawNL-start.drawNL
    const swallowed=z.foodNL-start.foodNL+z.waterNL-start.waterNL
    const removed=stock.reduce((s,v,j)=>s+(v-w.food[j].amount*150),0)
    arm.balance=Math.max(arm.balance,w.maxError,Math.abs(total-swallowed-(z.oralNL-start.oralNL)))
    arm.stockError=Math.max(arm.stockError,Math.abs(removed-total))
    if(z.ms%period===0||z.ms===arm.firstDraw||z.ms===arm.firstWater)arm.frames.push(r.map(v=>+v.toFixed(8)))
    for(const k of ['LB3a','wetDrive','ISN','BiT','RA','MN9','open'])arm.peaks[k]=Math.max(arm.peaks[k]??0,z[k])
    b=z
  }
  arm.final=b
  arm.ingestedWater=b.waterNL-start.waterNL
  arm.digest=sum.digest('hex')
  assert.equal(w.ms,end)
  return arm
}
let state=load(bin)
assert.equal(state.w.ms,h.ms)
meta.prior=measure(state.w,at,{},1000)
const split=saveCandidate(state,h.tag)
meta.splitHash=sha(split)
console.log('at',at,meta.prior.final.water,meta.prior.final.cropNL,meta.prior.final.waterNL)
const path=out+'.v8.gz'
assert.ok(!existsSync(path))
writeFileSync(path,split,{flag:'wx'})
save()
const treatments={continuous:{},noFoot:{waterFootProxy:true},noLips:{labellar:true},noWater:{ppk28:true},
  noISN:{ISN:true},noBiT:{BiT:true},noRA:{PRW075:true},noStateRelays:{stateRelays:true},noStretch:{Piezo:true},
  noLB3a:{LB3a:true},noGNG108:{GNG108:true},noMN9:{MN9:true},restore:{}}
for(const [label,cut] of Object.entries(treatments)){
  const arm=meta.arms[label]=measure(state.w,stop,cut,100)
  console.log(label,arm.firstFoot,arm.firstLip,arm.firstWater,arm.ingestedWater,arm.peaks.MN9)
  save()
  state=null
  globalThis.gc?.()
  if(label!=='restore')state=load(split)
}
const arms=Object.values(meta.arms)
const q=meta.arms
meta.checks={
  sameStart:arms.every(v=>JSON.stringify(v.start)===JSON.stringify(q.continuous.start)),
  sameResume:q.continuous.digest===q.restore.digest,
  mass:[meta.prior,...arms].every(v=>v.balance<1e-5&&v.stockError<1e-6&&v.mismatch===0),
  source:head===git('rev-parse','HEAD')&&clean(),
}
meta.observed={preExposure:q.continuous.start.footWater===0&&q.continuous.start.lipWater===0,
  intake: q.continuous.ingestedWater>0,noAccessWithoutMN9:q.noMN9.waterDrawNL===0,
  noAccessWithoutPPK:q.noWater.waterDrawNL===0,noAccessWithoutLB3a:q.noLB3a.waterDrawNL===0}
meta.integrity=Object.values(meta.checks).every(Boolean)
meta.complete=true
save()
console.log(meta.checks,meta.observed)
if(!meta.integrity)process.exitCode=1
