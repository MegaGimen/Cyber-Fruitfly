// Replay the same observed afferent packets on counterfactual membranes.
// No pulse, current or behaviour is injected into the unmodified animal.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { newPackets, deliver, timedAfferents } from '../thirst_circuit/court_events.mjs'
import { makeBank, integrateRelease, integrateTimed } from '../thirst_circuit/release_bank.mjs'
import model from '../thirst_circuit/engagement.json' with { type:'json' }
const [repo, scene, length, out]=process.argv.slice(2)
const ticks=Number(length)
assert.ok(repo && scene && Number.isInteger(ticks) && ticks>0 && !existsSync(out))
const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
assert.ok(clean())
const load=(k)=>import(pathToFileURL(resolve(repo,k)))
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const {prepare}=await load('integrated/room_catalog.mjs')
const digest=()=>createHash('sha256')
const code=(path)=>digest().update(readFileSync(new URL(path,import.meta.url))).digest('hex')
for(const file of ['court_inputs','frontal_network','engagement']) {
  const path='thirst_circuit/'+file+'.json'
  assert.equal(code('../'+path),digest().update(readFileSync(resolve(repo,path))).digest('hex'))
}
const w=new CandidateRoom(prepare(scene))
const a=w.flies.find(x=>x.sex==='M')
const e=a.reproductive.engagement, b=e.terminal, z=a.thirstCandidate.court
const rate=model.reference.referenceHz
const control=makeBank(2)
const arms={actualTiming:{},middleOnly:{cutTimedFront:true},frontOnly:{cutTimedMiddle:true},
  gradedOnly:{courtTo_engage:true},repeat:{}}
const prep=Object.entries(arms).map(([name,cut])=>({name,cut,queue:newPackets(),bank:makeBank(2),
  peakVm:[0,0],maxAbsContacts:[0,0],peakCount:[0,0],first:[null,null],trace:digest(),maxImbalance:0}))
const result={gitHead:git('rev-parse','HEAD'),gitDirty:false,
  harness:code('./court_timing.mjs'), solver:code('../thirst_circuit/release_bank.mjs'),
  projections:code('../thirst_circuit/court_events.mjs'), scene,ticks,rate,timedAfferents,complete:false,
  scope:'The unmodified reference controls every body and supplies the same recurrent input to all replay arms. Replay uses measured contact counts, source spike times from the model and an 18-step delay. A replay spike is not an action.',
  baseline:{peak:[0,0],total:[0,0],first:[null,null],peakDrive:[0,0],peakSmoothed:[0,0]},
  arms:{},samples:[],checks:{}}
let previousMiddle=0, previousFront=0
for(let frame=0;frame<ticks;frame++){
  w.step()
  assert.equal(b.ms,w.ms)
  const d=z.convergence
  assert.equal(d.steps,previousMiddle+1)
  assert.equal(z.front.steps,previousFront+1)
  previousMiddle=d.steps
  previousFront=z.front.steps
  const smoothed=d.output.engage
  for(let i=0;i<2;i++){
    integrateRelease(control,i,b.asp[i],rate)
    for(const k of ['vm','current','total','previous','count','refractory'])
      assert.equal(control[k][i],b.spiking[k][i],k+' at '+w.ms)
    const original=result.baseline
    original.peak[i]=Math.max(original.peak[i],control.vm[i])
    original.total[i]=control.total[i]
    original.peakDrive[i]=Math.max(original.peakDrive[i],b.asp[i])
    original.peakSmoothed[i]=Math.max(original.peakSmoothed[i],smoothed[i])
    if(control.count[i])original.first[i]??=w.ms-10+control.time[i*5]*.1
  }
  for(const r of prep){
    const q=r.queue, bank=r.bank
    deliver(q,z,r.cut)
    for(let i=0;i<2;i++){
      const tonic=b.asp[i]-smoothed[i]
      const count=integrateTimed(bank,i,tonic,rate,q.arrivals[i])
      r.peakVm[i]=Math.max(r.peakVm[i],bank.vm[i])
      r.maxAbsContacts[i]=Math.max(r.maxAbsContacts[i],Math.abs(q.contacts[i]))
      r.peakCount[i]=Math.max(r.peakCount[i],q.count[i])
      if(count)r.first[i]??=w.ms-10+bank.time[i*5]*.1
      const balance=Math.abs(q.emitted[i]-q.arrived[i]-q.remaining[i])
      r.maxImbalance=Math.max(r.maxImbalance,balance)
      if(r.name==='actualTiming'&&(count||frame%25===0))result.samples.push({
        ms:w.ms,i,tonic,filtered:smoothed[i],delivered:q.contacts[i],sourceTiming:[q.front[i],q.middle[i]],
        vm:bank.vm[i],control:control.vm[i],count,contact:a.stimulus.touch,
        x:a.x,y:a.y,z:a.z,heading:a.yaw})
    }
    r.trace.update(bank.vm).update(bank.current).update(bank.count).update(bank.time)
  }
  if((frame+1)%250===0)console.log(scene,w.ms,'reference',...control.total,'packet',...prep[0].bank.total)
}
for(const r of prep){
 const {name,cut,queue,bank,trace,...summary}=r
 result.arms[name]={cut,...summary,sourceEvents:[...queue.events],contacts:[...queue.emitted],pending:[...queue.remaining],spikes:[...bank.total],digest:trace.digest('hex')}
}
const s=result.arms
result.checks={
 originalEachTick: true, repeat:s.actualTiming.digest===s.repeat.digest,
 packets:prep.every(x=>x.maxImbalance<1e-7),
 sourceCounts:s.actualTiming.sourceEvents.every((n,i)=>n===s.frontOnly.sourceEvents[i]+s.middleOnly.sourceEvents[i]),
 current:s.actualTiming.contacts.every((n,i)=>Math.abs(n-s.frontOnly.contacts[i]-s.middleOnly.contacts[i])<1e-7),
 noPackets:s.gradedOnly.sourceEvents.every(x=>!x), unchanged:clean() && git('rev-parse','HEAD')===result.gitHead}
result.integrity=Object.values(result.checks).every(Boolean)
result.complete=true
writeFileSync(out+'.new',JSON.stringify(result,null,2)+'\n')
renameSync(out+'.new',out)
console.log(result.checks)
if(!result.integrity)process.exitCode=1
