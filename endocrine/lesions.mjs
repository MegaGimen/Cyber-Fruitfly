import {World} from './life.mjs'
import assert from 'node:assert/strict'
for(const k of ['intact','olfA','olfB','olfBoth','sNPF','AKHR','halt','P1','hearing','SPR','oviDN','copGABA','flight','zeroMotor']){
 const w=new World(42)
 if(k==='olfBoth')Object.assign(w.cut,{olfA:true,olfB:true})
 else if(k==='zeroMotor'){
  for(const a of w.flies){
   const block=Object.freeze(Object.fromEntries(Object.keys(a.command).map(k=>[k,0])))
   a.brain.output=()=>block
  }
 }else w.cut[k]=true
 let combined=0,peak=0
 for(let i=0;i<1300;i++){
  w.step()
  combined+=Number(w.flies[1].pair)*.01
  peak=Math.max(peak,w.flies[0].brain.pn)
 }
 console.log(JSON.stringify({k,...w.count,combined,peak,intake:w.flies[0].foodIntake,dist:w.flies[0].dist}))
 if(k==='zeroMotor'){
  assert(peak>.1)
  assert(w.flies.every(a=>a.dist===0&&a.foodIntake===0&&a.z===0))
  assert.equal(w.count.mates,0)
 }
 if(k==='oviDN'||k==='SPR')assert.equal(w.count.eggs,0)
 if(k==='hearing'||k==='P1')assert.equal(w.count.mates,0)
}
for(const k of ['intact','larval']){
 const w=new World()
 w.cut[k]=true
 for(let i=0;i<2800;i++)w.step()
 console.log(JSON.stringify({k:'development-'+k,...w.count}))
 assert(w.count.eggs>0)
 if(k==='larval')assert.equal(w.count.births,0)
 else assert(w.count.births>0)
}
