import test from 'node:test'
import assert from 'node:assert/strict'
import {tasteState,transduce} from '../thirst_circuit/gustation.mjs'
import {senseOsmolality,ppkOutputGain} from '../thirst_circuit/water_transduction.mjs'
import img from './ppk_osmolality.json' with {type:'json'}
import bins from '../dew/bins.json' with {type:'json'}
import {osmo} from '../endocrine/hydration.mjs'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,[a,b].join(' vs '))
test('Reported artificial bath endpoints and separate dry-animal contrast remain distinct',()=>{
 const p=img.ppk28_P,d=img.ppk28_D
 assert.equal(p.osmotic.n,10)
 assert.equal(p.fed.n,10)
 assert.equal(d.fed.n,8)
 assert.equal(d.dry.n,5)
 close(ppkOutputGain(0),1)
 close(ppkOutputGain(100),p.relative)
 close(ppkOutputGain(50),(1+p.relative)*.5)
 close(ppkOutputGain(-30),1)
 close(ppkOutputGain(200),p.relative)
 close(ppkOutputGain(100,{noPpkState:true}),1)
 close(ppkOutputGain(100,{ppkDesiccation:true}),d.relative)
})
test('Internal signal changes only release at a wet terminal. Contact and motor inputs are unchanged',()=>{
 const wet={waterPads:[0,0],waterLips:[1,0],sweetLips:[0,1],sweetLipsMM:[0,500],
   distalMM:[500,0,0,0,0,0],fourthMM:[0,500,0,0,0,0]}
 function current(water,cut={}) {
   const q=tasteState()
   senseOsmolality(q,{water,fluid:{}},cut)
   transduce(q,wet,cut,1,.01,.5,.5)
   return q
 }
 const a=current(.6),b=current(1),off=current(.6,{noPpkState:true})
 assert.deepEqual(a.sweet,b.sweet)
 assert.deepEqual(a.tarsal,b.tarsal)
 assert.deepEqual(a.waterTerminals,b.waterTerminals)
 assert.deepEqual(b.waterRelease,off.waterRelease)
 assert.deepEqual(a.water,b.water)
 close(a.waterRelease[0],bins.corrected[0]*ppkOutputGain(osmo({water:.6}))/100)
 close(a.waterRelease[1],0)
 assert.ok(a.waterRelease[0]>b.waterRelease[0])
 assert.deepEqual(a.force,b.force)
 for(const cut of [{ppk28:true},{taste:true},{labellar:true}]){
  assert.deepEqual([...current(.6,cut).waterRelease],[0,0])
 }
})
