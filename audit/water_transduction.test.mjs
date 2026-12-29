import test from 'node:test'
import assert from 'node:assert/strict'
import {tasteState,transduce} from '../thirst_circuit/gustation.mjs'
import {waterProfile} from '../thirst_circuit/water_transduction.mjs'
import bins from '../dew/bins.json' with {type:'json'}
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-12,[x,y].join(' versus '))
const s={distalMM:[0,0,0,0,0,0],fourthMM:[0,0,0,0,0,0],waterPads:[1,0],waterLips:[0,1]}
const step=(q,cut={},input=s,gate=1)=>transduce(q,input,cut,gate,.01,.5,.5)
test('Measured water response bins, 100 Hz reference, and equal two-second integrated release',()=>{
 const q=tasteState()
 let charge=0,tonic=0
 for(let i=0;i<200;i++){
   step(q)
   for(let j=0;j<2;j++){
     close(q.waterRelease[j],bins.corrected[Math.floor(i/20)]/100)
     close(q.water[j],1)
   }
   close(waterProfile((i+.5)*10,{waterRaw:true}),bins.water[Math.floor(i/20)]/100)
   charge+=q.waterRelease[0]
   tonic+=waterProfile((i+.5)*10,{waterConstant:true})
 }
 close(charge,tonic)
 for(let i=0;i<700;i++)step(q)
 close(q.waterRelease[0],bins.corrected.at(-1)/100)
 assert.deepEqual([...q.waterExposure],[2000,0,0,2000])
})
test('Physical side and organ have independent histories, no doubling, and a reversible barrier',()=>{
 const q=tasteState()
 for(let i=0;i<30;i++)step(q)
 step(q,{}, {...s,waterLips:[1,1]})
 close(q.waterRelease[0],bins.corrected[0]/100)
 close(q.waterRelease[1],bins.corrected[1]/100)
 step(q,{labellar:true})
 assert.deepEqual([...q.waterExposure],[320,0,0,0])
 assert.equal(q.waterRelease[1],0)
 step(q,{waterFootProxy:true})
 assert.equal(q.waterRelease[0],0)
 close(q.waterRelease[1],bins.corrected[0]/100)
 for(const cut of [{ppk28:true},{taste:true}]){
   step(q,cut)
   assert.deepEqual([...q.waterRelease],[0,0])
   assert.deepEqual([...q.waterExposure],[0,0,0,0])
 }
 step(q,{},s,.5)
 close(q.waterRelease[1],bins.corrected[0]/200)
 step(q,{legacyWaterDrive:true})
 assert.deepEqual([...q.waterRelease],[.9,1])
})
test('Dose history, clock and slow recovery controls affect only contacted water receptors',()=>{
 const diluted={...s,waterPads:[.25,0]}
 const a=tasteState(),b=tasteState()
 for(let i=0;i<60;i++){
   step(a,{},diluted)
   step(b,{wetClock:true},diluted)
 }
 close(a.waterExposure[0],150)
 close(b.waterExposure[0],600)
 assert.ok(a.waterRelease[0]>b.waterRelease[0])
 assert.equal(a.waterRelease[1],b.waterRelease[1])
 step(a,{wetSlowRecovery:true},{...s,waterLips:[0,0]})
 assert.ok(a.waterExposure[3]<600&&a.waterExposure[3]>0)
 assert.equal(a.waterRelease[1],0)
})
