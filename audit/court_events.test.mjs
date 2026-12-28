import test from 'node:test'
import assert from 'node:assert/strict'
import { makeBank, integrateRelease, integrateTimed, releaseScale } from '../thirst_circuit/release_bank.mjs'
import { newPackets, deliver, timedAfferents } from '../thirst_circuit/court_events.mjs'
import central from '../thirst_circuit/court_inputs.json' with {type:'json'}
import eye from '../thirst_circuit/frontal_network.json' with {type:'json'}

const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
test('A silent packet stream preserves every graded voltage, current, spike and reset',()=>{
 const a=makeBank(2),b=makeBank(2),v=new Float64Array(101)
 for(let j=0;j<100;j++) {
  const x=90*Math.cos(j/11)+23
  integrateRelease(a,1,x,160,j%31===0)
  integrateTimed(b,1,x,160,v,j%31===0)
  assert.deepEqual(b,a)
 }
})
test('Single signed spike gives the closed-form potential with no smoothing or duplicated delay',()=>{
 for(const n of [2.75,-37.125]){
  const z=makeBank(1),s=new Float64Array(101)
  s[22]=n
  integrateTimed(z,0,0,160,s)
  const amplitude=n*0.275
  close(z.current[0],amplitude*Math.exp(-78/50))
  close(z.vm[0],amplitude*(Math.exp(-78/200)-Math.exp(-78/50))/3)
 }
})
test('Mixed impulses match a separate 0.1-ms reference including refractory and carry-over intervals',()=>{
 const z=makeBank(1)
 let previous=0,current=0,v=0,refractory=0,total=0
 for(let k=0;k<102;k++){
  const contacts=25+15*Math.sin(k),u=contacts*160*releaseScale
  const a=new Float64Array(101)
  for(const t of [1,8,18,19,40,71,98,100])a[t]=154*Math.cos(k+t)
  const off=k===37
  const spike=[]
  for(let t=1;t<=100;t++){
   const d=t<=18?previous:u
   v=refractory?0:d+(v-d)*Math.exp(-1/200)+(current-d)*(Math.exp(-1/200)-Math.exp(-1/50))/3
   current=d+(current-d)*Math.exp(-1/50)+0.275*a[t]
   if (refractory)refractory--
   else if(v>7){spike.push(t);v=0;refractory=22}
  }
  previous=u
  if(off){current=v=previous=refractory=0;spike.length=0}
  total+=spike.length
  const count=integrateTimed(z,0,contacts,160,a,off)
  close(z.vm[0],v)
  close(z.current[0],current)
  assert.equal(z.total[0],total)
  assert.deepEqual(Array.from(z.time.slice(0,count)),spike)
 }
 assert.ok(total>30)
})
test('All registered sign-weighted spikes arrive once, even across a 10-ms frame boundary',()=>{
 assert.deepEqual(timedAfferents,{middle:307,front:39})
 const m=makeBank(central.groups.middle.length), f=makeBank(eye.newCells.length)
 const court={convergence:{spikes:m},front:{spikes:f}}
 const frames=[1,82,83,100]
 for(const x of [m,f])for(let j=0;j<x.vm.length;j++){
  x.count[j]=1
  x.time[j*5]=frames[j%4]
 }
 for(const cut of [{},{frontalOutputs:true},{courtTo_engage:true},{cutTimedMiddle:true}]) {
   const z=newPackets()
   const expect=[new Float64Array(119),new Float64Array(119)]
   const e=central.edges['middle>engage']
   if(!cut.courtTo_engage&&!cut.cutTimedMiddle)
     for(let k=0;k<e.length;k+=3){
       const i=e[k+1],sign=central.cells[central.groups.middle[i]][3]
       expect[e[k]][18+frames[i%4]]+=e[k+2]*sign
     }
   if(!cut.courtTo_engage&&!cut.frontalOutputs)
     for(const [i,j,w] of eye.edges['local>engage'])expect[j][18+frames[i%4]]+=w
   deliver(z,court,cut)
   const restored=structuredClone(z)
   for(let k=0;k<2;k++) {
     for(let t=1;t<=100;t++)close(z.arrivals[k][t],expect[k][t])
     for(let t=1;t<=18;t++)close(z.future[k][t],expect[k][t+100])
     close(z.emitted[k],z.arrived[k]+z.remaining[k],1e-8)
   }
   deliver(z,court,{courtTo_engage:true})
   deliver(restored,court,{courtTo_engage:true})
   assert.deepEqual(restored,z)
   for(let k=0;k<2;k++){
     for(let t=1;t<=18;t++)close(z.arrivals[k][t],expect[k][t+100])
     assert.equal(z.remaining[k],0)
     close(z.emitted[k],z.arrived[k],1e-8)
   }
 }
})
