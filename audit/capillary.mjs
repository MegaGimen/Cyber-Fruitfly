// Mechanics assay after Qin et al. 2024 Figure 1. External contacts and
// concentration are fixed. Neither the hinge, pump nor the flow is forced.
// This is an isolated preparation, not evidence of spontaneous behaviour.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [path,out,...plan]=process.argv.slice(2)
assert.ok(path&&out&&!existsSync(out)&&plan.length)
const root=resolve(path)
const load=s=>import(pathToFileURL(resolve(root,s)))
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const {prepare}=await load('integrated/room_catalog.mjs')
const {oralSenses,ingest}=await load('endocrine/feeding.mjs')
const {mealNL,pumpVolume,internalState}=await load('endocrine/hydration.mjs')
const hash=()=>createHash('sha256')
const meta={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  scope:'Fixed labellar pipette stimulus with no imposed muscle activity. Initial body state held for the neural preparation, crop and bolus accumulate. Each transfer uses the normal 0.5 ms ingest grid. Mean rate over the full trial and between complete compression onsets are separate.',
  referenceChamberNL:mealNL*pumpVolume,complete:false,rows:[]}
assert.equal(meta.gitDirty,false)
function save(){
 writeFileSync(out+'.part',JSON.stringify(meta,null,2)+'\n')
 renameSync(out+'.part',out)
}
const mean=arr=>arr.length?arr.reduce((s,x)=>s+x,0)/arr.length:null
function measure(spec) {
 const [sex,seconds,lesion,flavour='water']=spec.split('-')
 const ticks=Number(seconds)*100
 assert.ok(Number.isInteger(ticks)&&ticks>0&&['M','F'].includes(sex))
 const cut=lesion==='intact'||lesion==='restore'?{}:{[lesion]:true}
 const cfg=prepare('life')
 cfg.flies[0].sex=sex
 const world=new CandidateRoom(cfg,{cut})
 const a=world.flies[0], b=a.brain, c=a.thirstCandidate.circuit
 assert.equal(a.sex,sex)
 // Seed the live sensory buffers in the source-free start pose.
 world.step()
 const s=a.stimulus, q=a.digest, pump=b.feeding, h=a.thermal
 assert.equal(q.volume+a.foodIntake,0)
 const wet=flavour==='water', dry=flavour==='blank'
 const mM=flavour==='syrup'?1000:100
 const f={amount:40,pure:wet,nutrition:0,protein:0,sweetness:wet?0:1,waterFraction:wet?1:1-0.00062*342.3*mM/1000}
 const a0=f.amount, start=world.ms
 const cycles=[],samples=[],extension=[],aperture=[]
 let steps=0,maximum=0,minimum=Infinity,firstDraw=null,firstSwallow=null,last=0,was=false
 let n0=q.sips,compressionMS=0,peakOpen=0
 const digest=hash()
 const advance=pump.advance.bind(pump)
 pump.advance=(v,e,clamp,relax)=>{
   const now=steps*.5
   const volume=q.volume*mealNL
   if (volume>0) firstDraw??=now
   if (a.foodIntake>0) firstSwallow??=now
   maximum=Math.max(volume,maximum)
   if(q.sips>n0) {
     n0=q.sips
     const item={ms:now,drawNL:(a0-f.amount)*mealNL,swallowedNL:a.foodIntake*mealNL,
       fillNL:last,oralNL:volume,cycleLowNL:minimum,compressionMs:compressionMS}
     cycles.push(item)
     minimum=Infinity
     compressionMS=0
   }
   minimum=Math.min(minimum,volume)
   last=volume
   advance(v,e,clamp,relax)
   const closed=pump.swallow>.4||(q.compressing&&pump.swallow>=.2)
   if(closed)compressionMS+=.5
   if((steps%40===0||closed!==was)&&now<1000)
     samples.push([now,volume,pump.mdC,pump.valve,pump.fill,pump.swallow,pump.entry,pump.recovery,+closed])
   was=closed
   steps++
 }
 for(let j=0;j<ticks;j++){
   world.ms=start+10*(j+1)
   s.native=1
   s.thirst=internalState(h,a.h.akh,cut).dry
   s.crop=q.crop
   s.oral=a.oral
   s.lipTouch=[+!dry,+!dry]
   s.waterPads=[0,0]
   s.waterFoot=0
   s.waterLips=[+wet,+wet]
   s.sweetLips=[+(!wet&&!dry),+(!wet&&!dry)]
   s.sweetLipsMM=[mM,mM]
   s.distalMM.fill(0)
   s.fourthMM.fill(0)
   s.tarsal?.fill(0)
   oralSenses(a,s)
   if(q.cavity)s.bolus=q.volume/(q.cavity.chamberNL/mealNL)
   a.oral.input(s,cut)
   b.oral(s,0,cut)
   a.command=b.output(cut)
   peakOpen=Math.max(peakOpen,b.mouth.open)
   if(j>=100){
     extension.push(c.mn9)
     aperture.push(b.mouth.open)
   }
   if(world.transferLiquid)world.transferLiquid(a,dry?null:f)
   else ingest(a,dry?null:f)
   digest.update(JSON.stringify([q.sips,q.volume,a.foodIntake,c.mn9,b.mouth.open,pump.swallow,pump.fill,pump.entry]))
 }
 assert.equal(steps,ticks*20)
 const swallowed=a.foodIntake*mealNL
 const error=Math.abs((a0-f.amount)*mealNL-swallowed-q.volume*mealNL)
 const periods=cycles.slice(1).map((d,j)=>d.ms-cycles[j].ms)
 const strokes=cycles.slice(1).map((d,j)=>d.swallowedNL-cycles[j].swallowedNL)
 const full=cycles.slice(1).map(x=>x.fillNL)
 const empty=cycles.slice(1).map(x=>x.cycleLowNL)
 const compress=cycles.slice(1).map(x=>x.compressionMs)
 const report={spec,sex,ticks,flavour,cut,steps,cavity:q.cavity??null,firstDraw,firstSwallow,swallowedNL:swallowed,meanNLs:swallowed/Number(seconds),
   standardInput:{extension:mean(extension),aperture:mean(aperture),temperature:world.env.temperature},chamberPeakNL:maximum,peakOpen,maxErrorNL:error,n:cycles.length,periodMs:mean(periods),activeHz:periods.length?1000/mean(periods):null,
   perStrokeNL:mean(strokes),fillingMs:periods.length?mean(periods)-mean(compress):null,emptyingMs:mean(compress),peakNL:mean(full),residualNL:mean(empty),
   activeNLs:periods.length?1000*mean(strokes)/mean(periods):null,cycles,
   columns:['ms','bolusNL','mdC','MN10','MN12','MN11','CEMentry','recovery','closed'],samples,hash:digest.digest('hex')}
 assert.ok(error<1e-6)
 console.log(spec,report.activeHz,report.perStrokeNL,report.activeNLs,report.fillingMs,report.emptyingMs,swallowed)
 return report
}
for(const spec of plan){meta.rows.push(measure(spec));save();global.gc?.()}
meta.complete=true
assert.ok(clean()&&meta.gitHead===git('rev-parse','HEAD'))
save()
