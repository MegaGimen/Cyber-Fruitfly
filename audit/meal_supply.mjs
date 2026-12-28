// Start both worlds from the same physical animal before its first meal.
// The second preparation changes ONLY the initial stock in one dish.
// Report the trajectories, including continued feeding and depletion.
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve,join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const [repo,folder,caseName,site,until,file]=process.argv.slice(2)
const index=Number(site), endMs=1000*Number(until)
assert.ok(file && !existsSync(file) && ['original','large'].includes(caseName))
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const load=s=>import(pathToFileURL(resolve(repo,s)))
const {scene}=await load('survival3/layout.mjs')
const {restoreCandidate}=await load('thirst_circuit/checkpoint.mjs')
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const digest=()=>createHash('sha256')
const start=JSON.parse(readFileSync(join(folder,'state.json')))
const bytes=readFileSync(join(folder,start.name))
assert.equal(git('rev-parse',start.gitHead),git('rev-parse','HEAD'))
assert.ok(clean() && start.mode==='normal' && endMs>start.ms && endMs%10===0)
const {w}=restoreCandidate(bytes,()=>({w:new CandidateRoom(scene(1,1,start.mode)),meta:{}}),start.tag)
assert.equal(w.ms,start.ms)
assert.equal(w.flies.length,1)
const a=w.flies[0], c=a.thirstCandidate.circuit, e=a.reproductive.engagement
const dish=w.food[index], levels=w.food.map(x=>x.amount)
assert.ok(!dish.pure && dish.amount>0 && !a.stats.intakeBySource[index])
const reference=dish.amount
const large=Math.max(...w.food.filter(x=>!x.pure).map(x=>x.amount))
assert.ok(large>reference)
const r={gitHead:git('rev-parse','HEAD'),gitDirty:false,
 harness:digest().update(readFileSync(new URL(import.meta.url))).digest('hex'),
 input:digest().update(bytes).digest('hex'),start:start.ms,endMs,index,caseName,
 scope:'No commands, reference stock versus a larger initial stock equal to the other food dish. All observations on the same assembly. Last draw does not imply a satiety signal.',
 originalStockNL:reference*150,initialNL:0,first:null,last:null,depleted:null,lastFoot:null,lastLip:null,
 drawNL:0,afterOriginalNL:0,perSecond:[],checks:{},massError:0,mismatches:0,complete:false}
if(caseName==='large'){
 // Enter the additional initial inventory on BOTH sides of the world's
 // conservation ledger. Previously removed and ingested amounts stay fixed.
 const unconsumed=dish.initial-dish.amount
 dish.initial=large+unconsumed
 dish.amount=large
 w.check()
}
levels[index]=dish.amount
r.initialNL=dish.amount*150
r.geometry=w.food.map(({x,y,r})=>[x,y,r])
const intake=a.stats.intakeBySource.slice()
const startVolume=a.digest.volume*150, previousFood=a.stats.foodNL,previousWater=a.stats.waterNL
const read=()=>({
  ms:w.ms,alive:a.alive,x:a.x,y:a.y,z:a.z,heading:a.yaw,
  remainingNL:dish.amount*150,drawNL:a.stats.intakeBySource[index]-intake[index],
  waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,energy:a.e,water:a.thermal.water,
  cropNL:a.digest.crop*150,oralNL:a.digest.volume*150,overflowNL:a.thermal.fluid.overflow,
  tarsal:Math.max(...c.gustation.tarsal),lipTaste:Math.max(...c.gustation.sweet),MN9:c.mn9,
  opening:a.brain.mouth.open,DSK:a.h.dsk??null,asp:[...e.terminal.total],
})
const trajectory=digest()
const save=()=>{
 writeFileSync(file+'.part',JSON.stringify(r,null,2)+'\n')
 renameSync(file+'.part',file)
}
r.initial=read()
let before=0
while(w.ms<endMs && a.alive) {
  w.step()
  const draw=a.stats.intakeBySource[index]-intake[index]
  if(!r.originalCapacityReached){
    trajectory.update(JSON.stringify([w.ms,a.x,a.y,a.z,a.yaw,a.stats.foodNL,a.stats.waterNL,c.mn9]))
    if(draw>=r.originalStockNL-1e-7) {
      r.originalCapacityReached=w.ms
      r.beforeExhaustionHash=trajectory.copy().digest('hex')
    }
  }
  if(draw>before) {
    r.first??=w.ms
    r.last=w.ms
    if(!a.jaw.last?.valve||a.jaw.last.index!==index)r.mismatches++
  }
  if(dish.amount<=0)r.depleted??=w.ms
  if(a.stimulus.distalMM?.some(x=>x>0)||a.stimulus.fourthMM?.some(x=>x>0))r.lastFoot=w.ms
  if(a.stimulus.sweetLips?.some(x=>x>0))r.lastLip=w.ms
  const available=(levels[index]-dish.amount)*150
  const liquid=a.stats.intakeBySource.reduce((s,x,j)=>s+x-intake[j],0)
  const swallowed=a.stats.foodNL+a.stats.waterNL-previousFood-previousWater
  r.massError=Math.max(r.massError,Math.abs(available-draw),Math.abs(liquid-swallowed-a.digest.volume*150+startVolume),w.maxError)
  if(w.ms%1000===0)r.perSecond.push(read())
  if(w.ms%10000===0){
    console.log(caseName,w.ms,draw,dish.amount,c.mn9)
    save()
  }
  before=draw
}
r.end=read()
r.drawNL=before
r.afterOriginalNL=Math.max(0,before-r.originalStockNL)
r.checks={clock:w.ms===endMs,ledger:r.massError<1e-5 && r.mismatches===0,unchanged:clean()&&git('rev-parse','HEAD')===r.gitHead}
r.integrity=Object.values(r.checks).every(Boolean)
r.complete=true
save()
console.log('end',r.checks,r.first,r.last,r.depleted,r.afterOriginalNL)
if(!r.integrity)process.exitCode=1
