// Independent reconstruction of DNa12 threshold crossings and their signed
// contributions. This never writes into the animal, its environment or cells.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const [root, sceneName, num, path] = process.argv.slice(2)
const n=Number(num)
assert.ok(path && !existsSync(path) && Number.isInteger(n) && n>0)
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const load=name=>import(pathToFileURL(resolve(root,name)))
const db=name=>JSON.parse(readFileSync(resolve(root,'thirst_circuit/'+name+'.json')))
const central=db('court_inputs'), optic=db('frontal_network'), hz=db('engagement').reference.referenceHz
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const {prepare}=await load('integrated/room_catalog.mjs')
const {scene}=await load('survival3/layout.mjs')
const cfg=sceneName==='normal'?scene(1,1,'normal'):prepare(sceneName)
const w=new CandidateRoom(cfg), fly=w.flies.find(a=>a.sex==='M')
const e=fly.reproductive.engagement, b=e.terminal,z=fly.thirstCandidate.court
const {abs,max,exp}=Math
const meta={scene:sceneName,ticks:n,gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),complete:false,
  harness:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
  scope:'Observer only. Units are mV relative to rest, times in ms. An input contribution quantifies the voltage in the intact recorded trajectory. It is not the behavioural effect of a lesion.',
  events:[],error:{voltage:0,current:0,packet:0,decomposition:0},frames:0}
assert.ok(!meta.gitDirty)
const edges=[]
const side=z.convergence.plp
if(side){
 const pair=graph('plp_pair')
 for(const [dest,weight] of pair.output[0].entries())
  edges.push({dest,slot:0,weight,contacts:weight,body:pair.sites[0][1],type:'PLP092',group:'paired'})
}
const x=central.edges['middle>engage']
for(let j=0;j<x.length;j+=3){
  const [dest,slot,contacts]=x.slice(j,j+3)
  const [body,type,,sgn]=central.cells[central.groups.middle[slot]]
  edges.push({dest,slot,weight:contacts*sgn,contacts,body,type,group:'middle'})
}
for(const [slot,dest,weight,contacts] of optic.edges['local>engage']){
  const [,body,type]=optic.newCells[slot]
  edges.push({dest,slot,weight,contacts,body,type,group:'frontal'})
}
const impulse=age=>age>0?(exp(-age/200)-exp(-age/50))/3:0
const step=age=>age>0?1-(4*exp(-age/200)-exp(-age/50))/3:0
const response=(t,u)=>u.weight*(u.duration
  ?step(t-u.when)-step(t-u.when-u.duration)
  :.275*impulse(t-u.when))
const history=[[],[]],previous=[-Infinity,-Infinity], next=[new Float64Array(119),new Float64Array(119)]
const v=[0,0],g=[0,0],drive=[0,0],dead=[0,0],delta=exp(-1/200),eta=exp(-1/50)
const sum=x=>Object.values(x).reduce((s,y)=>s+y,0)
const record=(k,t,potential)=>{
  const reset=previous[k]+22,normalise=exp(-(t-reset)/200)
  const shares={},byNeuron=new Map()
  for(const entry of history[k]){
    const effect=response(t,entry)-(reset>0?response(reset,entry)*normalise:0)
    shares[entry.type]=(shares[entry.type]??0)+effect
    if(entry.body!=null){
      const r=byNeuron.get(entry.body)??{id:entry.body,type:entry.type,contacts:entry.contacts,source:entry.group,count:0,contribution:0}
      r.contribution+=effect
      r.count++
      if(entry.when<=t)r.lastArrivalMS=entry.when/10
      byNeuron.set(entry.body,r)
    }
  }
  meta.error.decomposition=max(meta.error.decomposition,abs(sum(shares)-potential))
  const strongest=Array.from(byNeuron.values()).sort((a,b)=>abs(b.contribution)-abs(a.contribution))
  const ordered=Object.entries(shares).sort((a,b)=>abs(b[1])-abs(a[1]))
  const pulse={atMS:t/10,cell:k,voltage:potential,net:sum(shares),previousMS:Number.isFinite(previous[k])?previous[k]/10:null,
    position:[fly.x,fly.y,fly.z,fly.yaw],touch:fly.stimulus.touch,others:w.flies.filter(a=>a!==fly).map(a=>[a.x,a.y,a.z,a.yaw]),
    P1:fly.brain.P1,pip:fly.brain.pip,clasp:e.curl,legSugar:max(...fly.thirstCandidate.circuit.gustation.tarsal),
    sweetLips:max(...fly.thirstCandidate.circuit.gustation.sweet),
    shares:Object.fromEntries(ordered),strongest:strongest.slice(0,20)}
  meta.events.push(pulse)
  console.log('spike',t/10,k,potential,...ordered.slice(0,5).map(([key,val])=>key+'='+val.toFixed(4)))
  previous[k]=t
}
const save=()=>{writeFileSync(path+'.tmp',JSON.stringify(meta,null,2)+'\n');renameSync(path+'.tmp',path)}
for(let tick=0;tick<n;tick++){
 const origin=w.ms*10
 w.step()
 assert.equal(w.ms,(tick+1)*10)
 assert.equal(b.packets.steps,tick+1)
 for(let j=0;j<2;j++){
   const row=next[j]
   row.copyWithin(1,101,119)
   row.fill(0,19)
   history[j]=history[j].filter(q=>q.when>=origin-6000)
 }
 for(let j=0;j<edges.length;j++){
   const p=edges[j],src=p.group==='frontal'?z.front.spikes:p.group==='paired'?side.spikes:z.convergence.spikes
   for(let h=0;h<src.count[p.slot];h++){
     const t=src.time[p.slot*5+h]+18
     next[p.dest][t]+=p.weight
     history[p.dest].push({...p,when:origin+t})
   }
 }
 for(let j=0;j<2;j++){
   const target=(b.asp[j]-b.eventCurrent[j])*hz*(.275*.005)
   history[j].push({when:origin+18,weight:target,type:'graded',duration:100})
   let seen=0
   const row=next[j]
   for(let t=1;t<=100;t++){
     meta.error.packet=max(meta.error.packet,abs(row[t]-b.packets.arrivals[j][t]))
     const d=t<=18?drive[j]:target
     v[j]=dead[j]?0:d+(v[j]-d)*delta+(g[j]-d)*(delta-eta)/3
     g[j]=d+(g[j]-d)*eta+.275*row[t]
     if(dead[j])dead[j]--
     else if(v[j]>7){
       assert.equal(b.spiking.time[j*5+seen],t)
       record(j,origin+t,v[j])
       seen++
       v[j]=0
       dead[j]=22
     }
   }
   assert.equal(seen,b.spiking.count[j])
   drive[j]=target
   meta.error.voltage=max(meta.error.voltage,abs(v[j]-b.spiking.vm[j]))
   meta.error.current=max(meta.error.current,abs(g[j]-b.spiking.current[j]))
 }
 meta.frames++
 if((tick+1)%500===0){console.log('frame',tick+1,...b.total);save()}
}
meta.outcomes={spikes:[...b.total],foodNL:fly.stats.foodNL,waterNL:fly.stats.waterNL,position:[fly.x,fly.y,fly.z]}
meta.checks={pairedInputs:meta.error.packet<1e-8,membrane:meta.error.voltage<1e-8&&meta.error.current<1e-8,
 ledger:meta.error.decomposition<1e-7,unchanged:clean()&&meta.gitHead===git('rev-parse','HEAD')}
meta.integrity=Object.values(meta.checks).every(Boolean)
meta.complete=true
save()
console.log(meta.checks)
if(!meta.integrity)process.exitCode=1
