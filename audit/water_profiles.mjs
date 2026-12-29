// Orthogonal receptor comparisons. No behavioral or metabolic correction
// is applied. The only intervention beyond the scene is in the neural mask.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [repo,out,suite='dose',ticksArg='300',modifier='']=process.argv.slice(2)
const ticks=Number(ticksArg)
assert.ok(repo&&out&&!existsSync(out)&&ticks>=70&&Number.isInteger(ticks))
const load=k=>import(pathToFileURL(resolve(repo,k)))
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const {prepare}=await load('integrated/room_catalog.mjs')
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const hash=()=>createHash('sha256')
const conditions={
  dose:{measured:{},raw:{waterRaw:true},relative:{waterRelative:true},
    static:{waterConstant:true},prior:{legacyWaterDrive:true},
    releaseOff:{ppk28:true},noPump:{MN11:true},restore:{}},
  osmotic:{pool:{},sated:{},noState:{noPpkState:true},dryRecord:{ppkDesiccation:true},
    prior:{legacyWaterDrive:true},noProbe:{waterFootProxy:true},noLips:{labellar:true},
    noGNG228:{GNG228:true},noClavicle:{ANXXX462a:true},noQuasimodo:{GNG042:true},noUsnea:{GNG175:true},restore:{}},
  challenge:{pool:{},sated:{},small:{},sugar:{},noProbe:{waterFootProxy:true},noLips:{labellar:true},
    noPPK:{ppk28:true},noLB3a:{LB3a:true},noRoundup:{GNG108:true},noMN9:{MN9:true},
    noMN11:{MN11:true},noMN12:{MN12:true},restore:{}},
  comparison:{pool:{},sated:{},small:{},sugar:{},stretchOff:{Piezo:true},
    noProbe:{waterFootProxy:true},noLips:{labellar:true},restore:{}},
  short:{pool:{},sated:{},small:{},sugar:{},restore:{}},
  history:{pool:{},doseTime:{wetClock:true},slowRecovery:{wetSlowRecovery:true},restore:{}},
}
assert.ok(Object.hasOwn(conditions,suite))
const r={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),complete:false,
  harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  scope:'Free contact. Matched pool with stroke, nerve, source and mass readouts. Physical concentration, presynaptic drive and neuron state recorded separately. Cadence 10 ms, mean of each population at frame end.',
  ticks,suite,modifier,arms:{},checks:{},phenotype:{}}
assert.ok(!r.gitDirty)
const extra=Object.fromEntries(modifier.split(',').filter(Boolean).map(k=>[k,true]))
function save(){writeFileSync(out+'.part',JSON.stringify(r,null,2)+'\n');renameSync(out+'.part',out)}
const {max,abs}=Math
function trial(arm,mask){
 const scene=arm==='small'?'dropSip':arm==='sugar'?'dropHalf':'pool'
 const cfg=prepare(scene)
 if(arm==='sated')cfg.flies[0].water=1
 const cut={...extra,...mask}
 const w=new CandidateRoom(cfg,{cut}),a=w.flies[0],c=a.thirstCandidate.circuit,t=c.gustation
 const read=k=>{const ids=c.g.byType.get(k);return ids.reduce((s,j)=>s+c.v[j],0)/ids.length}
 const row={scene,cut,initial:[a.x,a.y,a.z,a.yaw,a.thermal.water,a.e],
   draw:null,firstWet:null,firstLip:null,firstSwallow:null,lateDraw:null,lateSwallow:null,
   samples:[],peak:{},mismatches:0,sourceError:0,balance:0}
 const h=hash(),stocks=w.food.map(v=>v.amount)
 let previous=0,swallowed=0
 for(let j=1;j<=ticks;j++){
   const old=[...a.stats.intakeBySource]
   w.step()
   const f=a.stimulus,y=a.stats,wet=max(...f.waterPads),lip=max(...f.waterLips)
   const total=y.intakeBySource.reduce((x,v)=>x+v,0),q=a.digest
   const now=y.waterNL+y.foodNL
   const signals={ms:w.ms,waterNL:y.waterNL,foodNL:y.foodNL,drawNL:total,oralNL:q.volume*150,
     cropNL:q.crop*150,bodyWater:a.thermal.water,energy:a.e,overflow:a.thermal.fluid.overflow,
     wet,lip,osmoShift:t.internalShift??0,ppkGain:t.ppkGain??1,lipTouch:max(...f.lipTouch),occupancy:max(...t.water),afferent:max(...(t.waterRelease??t.water)),
     foot:max(...(t.waterTerminals??[0]).slice(0,2)),labellar:max(...(t.waterTerminals??[0,0,0,0]).slice(2)),
     LB3a:read('LB3a'),GNG175:read('GNG175'),GNG228:read('GNG228'),GNG108:read('GNG108'),
     DNge173:read('DNge173'),BiT:read('PRW004'),ISN:read('ISN'),MN9:c.mn9,MN4:c.mn4,
     opening:a.brain.mouth.open,labL:c.labL,labR:c.labR,x:a.x,y:a.y,z:a.z,yaw:a.yaw}
   const values=Object.values(signals)
   assert.ok(a.alive&&values.every(Number.isFinite))
   r.fields??=Object.keys(signals)
   if(wet>0)row.firstWet??=w.ms
   if(signals.lipTouch>0)row.firstLip??=w.ms
   if(total>previous+1e-9){
     row.draw??=w.ms
     row.lateDraw=w.ms
     const liquid=a.jaw.last
     if(!liquid?.valve||!signals.lipTouch||!(y.intakeBySource[liquid.index]>old[liquid.index]))row.mismatches++
   }
   if(now>swallowed+1e-9){row.firstSwallow??=w.ms;row.lateSwallow=w.ms}
   previous=total
   swallowed=now
   row.sourceError=max(row.sourceError,abs(total-stocks.reduce((s,n,i)=>s+(n-w.food[i].amount)*150,0)))
   row.balance=max(row.balance,w.maxError,abs(total-now-q.volume*150))
   if(j===70)row.early={food:y.foodNL,water:y.waterNL,stroke:q.sips}
   for(const k of ['wet','lip','occupancy','afferent','LB3a','GNG175','GNG228','GNG108','DNge173','MN9','opening'])
      row.peak[k]=max(row.peak[k]??0,signals[k])
   if(j%10===0||j===1||j===ticks||row.firstSwallow===w.ms||row.firstLip===w.ms)row.samples.push(values.map(v=>+v.toFixed(8)))
   h.update(JSON.stringify(values))
 }
 row.digest=h.digest('hex')
 row.waterNL=a.stats.waterNL
 row.foodNL=a.stats.foodNL
 row.sips=a.digest.sips
 return row
}
for(const [k,cut] of Object.entries(conditions[suite])){
 const t=r.arms[k]=trial(k,cut)
 console.log(k,'wet/lip/swallow',t.firstWet,t.firstLip,t.firstSwallow,'water/food',t.waterNL.toFixed(3),t.foodNL.toFixed(3),'LB3a MN9',t.peak.LB3a.toFixed(3),t.peak.MN9.toFixed(3))
 save()
 globalThis.gc?.()
}
const a=r.arms,v=a.pool??a.measured
r.checks={immutable:clean()&&git('rev-parse','HEAD')===r.gitHead,restore:v.digest===a.restore.digest,
  noGhost:Object.values(a).every(x=>x.mismatches===0&&x.balance<1e-5&&x.sourceError<1e-5)}
r.phenotype.early=v.early.water>0&&v.early.stroke>0
if(ticks===1000)r.phenotype.pool10s=v.waterNL>30
if(a.small&&ticks>=450)r.phenotype.dropSip=a.small.waterNL>.3
if(a.sugar)r.phenotype.dropHalf=a.sugar.foodNL>0
for(const k of ['releaseOff','noPump','noPPK','noLB3a','noRoundup','noMN9','noMN11','noMN12'])
 if(a[k])r.checks[k]=a[k].waterNL===0
r.complete=true
r.integrity=Object.values(r.checks).every(Boolean)
r.allPassed=r.integrity&&Object.values(r.phenotype).every(Boolean)
save()
console.log(r.checks,r.phenotype)
if(!r.allPassed)process.exitCode=1
