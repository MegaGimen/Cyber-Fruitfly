// Open-loop projection assay, never used by a simulated body. Ratios are
// per-group effects from Figure 7G, not reconstructed molecular kinetics.
// Sensory spikes differ in measurement window from the phasic calibration.
// Compare relative increments only. Fig. 8 shows some foreleg receptors,
// not a leg-by-leg gain, so bracket the transfer rather than assume one.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import source from './dsk_measurement.json' with {type:'json'}

const root=resolve(process.argv[2]), path=resolve(process.argv[3])
assert.ok(!existsSync(path))
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
assert.ok(clean())
const load=(s)=>import(pathToFileURL(resolve(root,s)))
const {UnifiedLocalCircuit,UNIFIED_G:g}=await load('thirst_circuit/candidate.mjs')
const {internalState}=await load('endocrine/hydration.mjs')
const {lightOverStarved: light,refedOverStarved: refed}=source.panel7G
const hash=x=>createHash('sha256').update(x).digest('hex')
const data={
  gitHead:git('rev-parse','HEAD'),gitDirty:false,complete:false,harness:hash(readFileSync(new URL(import.meta.url))),
  source:source.sha256, light,refed,
  scope:'At matched hormone and mechanical inputs, multiply only sugar-axon transmission to the central circuit. Compare the female labellum ratio at 100 mM, its hypothetical foreleg extension, and a hypothetical all-leg envelope including 1 M. Refed is not a Dsk-only intervention. No injections into the body or state-dependent rules. No timing inference.',
  cohorts:{}, trials:{},checks:{},
}
const cells=(...labels)=>labels.flatMap(k=>Array.from(g.byType.get(k)))
const lips=new Set(cells('LB3b','LB3c')),legs=new Set(cells('LgAG2','LgLG4'))
for(const i of legs) assert.ok(Number.isInteger(g.nodes[i].leg) && g.nodes[i].leg>=0 && g.nodes[i].leg<6)
const front=new Set([...legs].filter(i=>g.nodes[i].leg<2))
const mn9=cells('MN9')
const signals=['GNG353','GNG521','DNge173','DNge174','GNG108','MN9','MN4a','MN6']
const read=signals.map(k=>cells(k))
const full=g.inSum.slice(),w0=g.edgeW.slice()
const arms={
 baseline:[1,new Set()], lip:[light,lips], foreleg:[light,new Set([...lips,...front])],
 all:[light,new Set([...lips,...legs])], refedAll:[refed,new Set([...lips,...legs])],
 disconnected:[0,new Set([...lips,...legs])],restore:[1,new Set()],
}
const mean=(v,indices)=>indices.reduce((a,j)=>a+v[j],0)/indices.length
const save=()=>{
 writeFileSync(path+'.part',JSON.stringify(data,null,2)+'\n')
 renameSync(path+'.part',path)
}
function trial(surface,mm,late,design) {
 const c=new UnifiedLocalCircuit(),wet=surface==='water'
 const a={thermal:{water:wet?0.756:0.94,fluid:{}},h:{akh:0,insulin:0.72,tyramine:0.7},brain:{alarm:0}}
 const array=n=>new Float64Array(n)
 const s={native:1,crop:0,humidity:[50,50],thirst:internalState(a.thermal,0,{}).dry,
  tarsal:array(6),waterPads:array(2),waterLips:array(2),sweetLips:array(2),sweetLipsMM:[mm,mm],distalMM:array(6),fourthMM:array(6)}
 if(late) for(const x of [c.gustation.lipAdapt,c.gustation.fourthAdapt,c.gustation.adapt]) x.fill(7)
 const count=surface==='feet'?6:surface==='foreleg'?2:0
 const e={glucose:1,prw:array(4),prwIn:array(1),isn:array(4),ipc:array(16)}
 c.initEndocrine(e)
 const d=createHash('sha256'), cut={}
 const stats={peak:0,post:0,raw:0,terminal:0,steady:{},digest:null}
 const totals=array(read.length)
 for(let tick=1;tick<=145;tick++) {
   const on=tick<=110
   s.distalMM.fill(on?mm:0,0,count)
   s.fourthMM.fill(on?mm:0,0,count)
   s.sweetLips.fill(+(on&&surface==='lip'))
   s.waterLips.fill(+(on&&wet))
   c.stepEndocrine(a,e,cut)
   c.step(s,a.h,a,cut,0.01)
   const value=mean(c.v,mn9)
   if(on) {
      stats.peak=Math.max(stats.peak,value)
      if(tick>80) {
        for(let j=0;j<read.length;j++) totals[j]+=mean(c.v,read[j])
        stats.raw+=Math.max(...c.gustation.sweet,...c.gustation.tarsal,...c.gustation.water)/30
        let terminal=0
        for(const j of surface==='lip'?lips:legs) terminal=Math.max(terminal,c.v[j]*(design[1].has(j)?design[0]:1))
        stats.terminal+=terminal/30
      }
   } else stats.post=value
   d.update(c.v).update(c.vMean)
 }
 for(let j=0;j<read.length;j++)stats.steady[signals[j]]=totals[j]/30
 stats.digest=d.digest('hex')
 return stats
}
const plan=[
 ['water',0,false],['lip',100,false],['foreleg',100,false],['feet',100,false],
 ['foreleg',100,true],['feet',100,true],['feet',1000,true],
]
for(const [name,design] of Object.entries(arms)) {
 const [factor,targets]=design
 let n=0
 for(let k=0;k<g.edgeW.length;k++)if(targets.has(g.srcIdx[k])) {
   g.edgeW[k]=w0[k]*factor
   n++
 }
 data.cohorts[name]={factor,cells:targets.size,edges:n}
 const rows=data.trials[name]={}
 try {
   for (const [s,mm,aged] of plan) {
     const label=[s,mm,aged?'late':'fresh'].join('_')
     rows[label]=trial(s,mm,aged,design)
   }
 } finally {g.edgeW.set(w0)}
 console.log(name,Object.values(rows).map(x=>+x.steady.MN9.toFixed(5)).join(' '))
 save()
 global.gc?.()
}
const t=data.trials
const keys=Object.keys(t.baseline)
data.checks.restore=keys.every(k=>t.baseline[k].digest===t.restore[k].digest)
data.checks.water=Object.values(t).every(r=>r.water_0_fresh.digest===t.baseline.water_0_fresh.digest)
data.checks.fixedReceptor=keys.every(k=>Object.values(t).every(x=>x[k].raw===t.baseline[k].raw))
data.checks.sameInputs=keys.every(k=>t.lip[k].digest===t.baseline[k].digest||k.startsWith('lip'))
data.checks.noSugar=keys.every(k=>k.startsWith('water')||t.disconnected[k].peak===0)
data.checks.loads=g.inSum.every((v,i)=>v===full[i]) && g.edgeW.every((v,i)=>v===w0[i])
data.checks.complete=clean()&&git('rev-parse','HEAD')===data.gitHead
data.integrity=Object.values(data.checks).every(Boolean)
data.complete=true
save()
console.log(data.checks)
if(!data.integrity)process.exitCode=1
