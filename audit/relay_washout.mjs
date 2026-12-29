// A local electrical preparation. Freeze a copy of a natural encounter
// after initial recording. Only the recurrent cells of this same population
// continue after the withdrawal time. The exercising fly receives no input
// from this assay. No geometry, activation or weight is fitted to an action.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [root,out,scene='orchard',sample='140',masks='']=process.argv.slice(2)
const ticks=+sample
const mask=Object.fromEntries(masks.split(',').filter(Boolean).map(key=>[key,true]))
assert.ok(root&&out&&!existsSync(out)&&Number.isInteger(ticks)&&ticks>0)
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const get=file=>import(pathToFileURL(resolve(root,file)))
const json=file=>JSON.parse(readFileSync(resolve(root,'thirst_circuit/'+file+'.json')))
const {CandidateRoom}=await get('thirst_circuit/candidate.mjs')
const {prepare}=await get('integrated/room_catalog.mjs')
const {relayInput,recordRelayRelease,relayReserve}=await get('thirst_circuit/relay_feedback.mjs')
const {integrateRelease,makeBank,filterReleases}=await get('thirst_circuit/release_bank.mjs')
const net=json('court_inputs'),pair=json('plp_pair')
const hz=json('engagement').reference.referenceHz,units=net.groups.middle,n=units.length
const fields=units.map(k=>net.cells[k])
const special=pair.projections.middle.filter(r=>r[1]===1)
const sha=()=>createHash('sha256')
const report={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),
  harness:sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  complete:false,scene,ticks,mask,scope:'A copy of relay voltages and release states at one natural time. After the copy, isolate the 968-cell pool from every external afferent. Retain its own 22 previously registered PLP terms. Per-cell terms come from the same specimen. Not a free-behavior assay after isolation.',
  intact:[],arms:{}}
assert.ok(!report.gitDirty)
const summarize=(v,z)=>{
 let active=0,count=0,depolarized=0
 for(let i=0;i<n;i++){
   active+=+(z.count[i]>0)
   count+=z.count[i]
   depolarized+=+(z.vm[i]>0)
 }
 return {active,count,depolarized,peak:Math.max(...v),maxVM:Math.max(...z.vm),maxCurrent:Math.max(...z.current)}
}
const byClass=JSON.parse(readFileSync(new URL('./relay_transmitters.json',import.meta.url)))
const split=process.argv.includes('--transmitters')
const noCurrent=(keys)=>new Set(byClass.unassigned.filter(a=>keys.includes(a.consensus)).map(a=>a.body))
function retreat(start,cut,block=null){
 const z=structuredClone(start.spikes),v=start.membrane.slice(),u=new Float64Array(n)
 const reservoir=start.reserve?structuredClone(start.reserve):relayReserve?.()
 const h=sha(),series=[],ev=new Uint32Array(n)
 let total=0,last=0,terminal=0
 for(let k=1;k<=300;k++){
   u.fill(0)
   for(const [i,,size,,,,sign]of special)u[pair.owner[1]]+=v[i]*(size*sign)
   relayInput(v,u,cut,block,reservoir)
   for(let i=0;i<n;i++){
     const count=integrateRelease(z,i,u[i],hz)
     v[i]=filterReleases(z,i,v[i],.035,hz)
     if(count){
       total+=count
       last=k*10
       if(k>200){ev[i]+=count;terminal+=count}
     }
   }
   if(reservoir)recordRelayRelease(reservoir,z,cut)
   h.update(v).update(z.vm).update(z.current).update(z.count)
   if(k<=25||k%10===0)series.push({ms:k*10,...summarize(v,z)})
 }
 return {cut,digest:h.digest('hex'),series,total,last,terminal,
   lateCells:Array.from(ev).flatMap((v,i)=>v?[[...fields[i].slice(0,2),v]]:[])}
}
// Keep only the chosen transfer assumptions in the isolated preparation.
// The noRelayReturn exposure control changes the lead-in only.
const protocol=Object.fromEntries(Object.entries(mask).filter(([k])=>
 ['noRelayDepletion','relayEvoked','relayFastOnly','relayLegacySigns'].includes(k)))
report.postWithdrawalProtocol=protocol
const w=new CandidateRoom(prepare(scene),{cut:mask})
const m=w.flies.find(a=>a.sex==='M')
const v=m.thirstCandidate.court.convergence
let exposure=0,emitted=0
for(let k=1;k<=ticks;k++){
 w.step()
 exposure+=+(m.stimulus.sites.length>0)
 const snap=summarize(v.membrane,v.spikes)
 emitted+=snap.count
 if(k===1||k===ticks||k%10===0)report.intact.push({ms:w.ms,exposure,emitted,...snap})
}
report.source=sha().update(v.spikes.vm).update(v.spikes.current).update(v.membrane).digest('hex')
for(const [label,cut]of Object.entries({intact:{},off:{noRelayReturn:true},
  noExcitation:{noRelayExcitation:true},noInhibition:{noRelayInhibition:true},restore:{}})){
 const r=report.arms[label]=retreat(v,{...protocol,...cut})
 console.log(label,r.total,r.last,r.terminal,r.lateCells.length)
}
if(split){
  // All arms start at exactly the same end of exposure. Clamp only these
  // outgoing currents on the NEW within-relay edges during isolation.
  report.registry=sha().update(readFileSync(new URL('./relay_transmitters.json',import.meta.url))).digest('hex')
  for(const [key,classes] of Object.entries({noDA:['dopamine'],noOA:['octopamine'],noUnresolved:['unclear'],
    noAmines:['dopamine','octopamine'],knownFast:['dopamine','octopamine','unclear']})){
    const stop=noCurrent(classes)
    const arm=report.arms[key]=retreat(v,protocol,stop)
    arm.blockedOutgoingIds=[...stop]
    console.log(key,arm.total,arm.last,arm.terminal,arm.lateCells.length)
  }
}
report.blank=retreat({spikes:makeBank(n),membrane:new Float64Array(n)},{})
report.checks={origin:report.source===sha().update(v.spikes.vm).update(v.spikes.current).update(v.membrane).digest('hex'),
  same:report.arms.intact.digest===report.arms.restore.digest,
  silent:report.blank.total===0&&report.blank.series.every(s=>s.peak===0&&s.depolarized===0),
  passive:report.arms.off.terminal===0,immutable:clean()&&git('rev-parse','HEAD')===report.gitHead}
report.observed={activeAfterTwoSeconds:report.arms.intact.terminal>0}
report.integrity=Object.values(report.checks).every(Boolean)
report.complete=true
writeFileSync(out+'.part',JSON.stringify(report,null,2)+'\n')
renameSync(out+'.part',out)
if(!report.integrity)process.exitCode=1
