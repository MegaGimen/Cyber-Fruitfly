// Separate from live model. The Ohashi et al. fit is a comparator, never
// a transfer function. Only particle velocity samples reach the antennae.
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import ref from './interval_reference.json' with { type:'json' }
const [repo,out,which='all']=process.argv.slice(2)
assert.ok(repo&&out&&!existsSync(out))
const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const sha=()=>createHash('sha256')
const load=k=>import(pathToFileURL(resolve(repo,k)))
const {ReproductiveCircuit}=await load('reproduction/oviposition.mjs')
const {bindHearing}=await load('thirst_circuit/hearing.mjs')
const {acousticRate}=await load('thirst_circuit/arista.mjs')
const db=JSON.parse(readFileSync(resolve(repo,'thirst_circuit/auditory.json')))
const {groups,cells,edges}=db
const A=groups.relay.map(i=>cells[i])
const b1=A.flatMap((a,i)=>['CB1078','CB1542'].includes(a[1])?[i]:[])
assert.equal(b1.length,26)
const drive=new Map(), output=new Map()
for(const [k,bank] of [['JO-B>relay',drive],['relay>relay',output]]){
  const r=edges[k]
  for(let i=0;i<r.length;i+=3){
    if(bank===output&&!b1.includes(r[i]))continue
    const j=bank===drive?r[i]:r[i+1]
    const n=A[j]
    if((n[4]||n[5])!=='gaba'||b1.includes(j))continue
    bank.set(j,(bank.get(j)??0)+r[i+2])
  }
}
const inhib=[...drive.keys()].filter(j=>output.has(j)).sort((a,b)=>a-b)
const registry=inhib.map(i=>[A[i][0],A[i][1],drive.get(i),output.get(i)])
const r={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),complete:false,
  harness:sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),which,
  reference:ref,registry,
  scope:'Ohashi 2023 Figure 4. Twenty single-cycle pulses. Passive BANC preparation. Intact sensory mechanics, fixed specimen and sound pressure across intervals. Non-overlapping 100 ms camera exposure means are activity proxies, not fluorescence. Neither opening nor coupling is an assay success criterion here.',
  columns:'ms JO-B B1 phasicBR GABA vpoEN pC2l vpoDN pC1 aperture',
  rows:{},profiles:{},checks:{},phenotype:{}}
assert.ok(!r.gitDirty&&inhib.length>0)
function save(){
  writeFileSync(out+'.part',JSON.stringify(r,null,2)+'\n')
  renameSync(out+'.part',out)
}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const subset=(x,g)=>g.reduce((z,i)=>z+x[i],0)/g.length
function trial(ipi,cut={},hz=ref.waveformHz,peak=ref.peakToPeakMmPerS/2){
 const b=new ReproductiveCircuit(),s={pressure:0,alarm:0,compliance:0,siteSugar:0,hunger:0,uterinePressure:0,terminalTouch:0}
 const fly={brain:{banc:b},thirstCandidate:{},stimulus:s}
 bindHearing(fly)
 const x=fly.thirstCandidate.hearing
 const period=ipi*acousticRate/1000
 const duration=Math.ceil(ref.pulseCycles*acousticRate/hz)
 const N=(ref.pulses-1)*period+duration
 assert.ok(duration<period && Number.isInteger(period))
 const waveform=new Float64Array(Math.ceil(N/s.acoustic.length)*s.acoustic.length)
 for(let pulse=0;pulse<ref.pulses;pulse++){
   for(let j=0;j<duration;j++)
     waveform[pulse*period+j]=peak*Math.sin(2*Math.PI*hz*j/acousticRate)
 }
 const pre=800,post=500
 const records=[],digest=sha(),ears=sha()
 for(let ms=-pre;ms<waveform.length*1000/acousticRate+post;ms+=10){
   s.acoustic.fill(0)
   const begin=ms*acousticRate/1000
   if(begin>=0&&begin<waveform.length)s.acoustic.set(waveform.subarray(begin,begin+s.acoustic.length))
   b.step(s,{sp:0,load:0},cut,.01)
   const row=[ms+10,x.activity[1],subset(x.rate.relay,b1),subset(x.voltage.relay,b1),subset(x.rate.relay,inhib),
     mean(b.vpoEN),mean(b.pC2l),mean(b.vpo),mean(b.pC1),b.aperture]
   assert.ok(row.every(Number.isFinite))
   records.push(row)
   digest.update(JSON.stringify(row))
   ears.update(JSON.stringify(x.activity))
 }
 const number=ref.cameraMs/10
 const report={ipi,hz,peak,samples:N,durationMs:N*1000/acousticRate,pulses:ref.pulses,
   digest:digest.digest('hex'),ears:ears.digest('hex'),camera:[],signals:{}}
 for(let i=0;i<=records.length-number;i+=number)
   report.camera.push([records[i+number-1][0],...records[0].slice(1).map((v,j)=>mean(records.slice(i,i+number).map(a=>a[j+1])))])
 for(const [i,name] of r.columns.split(' ').entries()){
   if(!i)continue
   const baseline=mean(report.camera.filter(a=>a[0]<=0&&a[0]>-300).map(a=>a[i]))
   const during=records.filter(a=>a[0]>0&&a[0]-10<report.durationMs)
   const block=report.camera.filter(a=>a[0]>0&&a[0]-ref.cameraMs/2<=report.durationMs)
   report.signals[name]={baseline,peak:Math.max(...block.map(a=>a[i]))-baseline,
     max10ms:Math.max(...during.map(a=>a[i]))-baseline,mean:mean(during.map(a=>a[i]))-baseline,
     integral:during.reduce((x,a)=>x+(a[i]-baseline)*.01,0)}
 }
 return report
}
const arms={intact:[{},ref.intervalsMs],noFeedforward:[{bancIds:registry.map(x=>x[0])},[15,25,35]],
  noEar:[{hearing:true},[25]],silent:[{},[25],167,0],restore:[{},[25]]}
if(which==='all')Object.assign(arms,{recorded:[{},[15,25,35],170],otherCarrier:[{},[15,25,35],310],noReturn:[{noAuditoryReturns:true},[15,25,35]]})
for(const [key,[cut,intervals,hz,peak]] of Object.entries(arms)){
 const q=r.rows[key]=[]
 for(const ipi of intervals){
   const z=trial(ipi,cut,hz,peak)
   q.push(z)
   console.log(key,ipi,...['JO-B','B1','GABA','vpoEN','vpoDN'].map(k=>z.signals[k].peak.toFixed(5)))
   save()
 }
 globalThis.gc?.()
}
const a=r.rows.intact
for(const key of ['JO-B','B1','GABA','vpoEN','pC2l','vpoDN','aperture']){
 const raw=a.map(z=>z.signals[key].peak)
 const total=raw.reduce((x,v)=>x+v,0)
 const scaled=raw.map(x=>total>0?x/total:0)
 r.profiles[key]={preferredMs:a[raw.indexOf(Math.max(...raw))].ipi,scaled}
 if(key==='B1')r.profiles[key].mae=mean(scaled.map((x,i)=>Math.abs(x-ref.fittedProfile[i])))
}
r.checks={
  equalDose:a.every(v=>v.pulses===20&&v.peak===23.6),
  restore:a[1].digest===r.rows.restore[0].digest,
  receptors:r.rows.noEar[0].digest===r.rows.silent[0].digest,
  upstream:r.rows.noFeedforward.every((v,i)=>v.ears===a[i].ears),
  silentInhibition:r.rows.noFeedforward.every(v=>v.signals.GABA.peak===0),
  immutable:clean()&&r.gitHead===git('rev-parse','HEAD')}
r.phenotype={
  b1Prefers25:r.profiles.B1.preferredMs===25,
  earlyAttenuation:a[0].signals.B1.peak<a[1].signals.B1.peak,
  strongerWithoutInhibition:r.rows.noFeedforward[0].signals.B1.peak>a[0].signals.B1.peak}
r.integrity=Object.values(r.checks).every(Boolean)
r.complete=true
save()
console.log(r.checks,r.phenotype)
if(!r.integrity)process.exitCode=1
