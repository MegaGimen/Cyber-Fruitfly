// A unilateral liquid fixture for the sensor only. It cannot draw liquid or
// set a motion. Use each registration and swap which leg of the matrix is cut.
import {Sensilla,TipAfferents,matchSites}from './pores.mjs'
import {models,labels}from './tips.mjs'
import {sites}from '../dew/receptor.mjs'
import {water,sugar,side,indices}from '../sap/domain.mjs'
import {bristles,lobes}from './receiver.mjs'
import {build,placeMouth,ends}from '../labella/placement.mjs'
import {Vector3}from '../unified/rig_math.mjs'
import {contacts}from '../labella/wet.mjs'
import angle from './angle.json'with{type:'json'}
import assert from 'node:assert/strict'
const neutral={alive:true,x:0,y:0,z:0,yaw:0,turn:0,pitch:0,wingL:0,wingR:0,
   pump:0,hinge:0,labL:0,labR:0,gulp:0,bolus:0,lipPitch:[angle.rest,angle.rest]}
const base=placeMouth(neutral)
const pose={...neutral,z:.25-base.low-.05}
const rig=placeMouth(pose)
const feet=new Float64Array(10)
let trials=0,tipOnly=0
for(const m of models){
  const area=new Sensilla(53129,m)
  assert.deepEqual(area.correspondence,matchSites(m))
  for(const [label,pairs]of [['water',sites.map(r=>r[1])],['sweet',sugar.map(i=>side(i)==='L'?0:1)],['hair',lobes]]){
    const match=area.correspondence[label]
    for(const [j,slot]of match.entries())assert.equal(pairs[j],Math.floor(slot/31))
    assert.equal(match.length,new Set(match).size)
  }
  for(const [l,group]of area.atlas.tips.entries()){
   const object=rig[ends[l].name]
   for(const site of group){
    const a=new Vector3().copy(site.base).applyQuaternion(object.q).add(object.x)
    const b=new Vector3().copy(site.tip).applyQuaternion(object.q).add(object.x)
    assert.ok(Math.abs(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)-site.length)<2.e-8)
    if(site.length===0||b.z>.25||b.z<0)continue
    // Small sensor fixture. It must only reach the addressed terminal.
    const target=[{x:b.x,y:b.y,r:1e-7,pure:true,amount:1}]
    const touched=contacts(rig,target)
    area.update(pose,touched,target)
    const active=area.activeSites.reduce((s,v)=>s+v,0)
    assert.equal(active,1)
    assert.equal(area.activeSites[31*l+labels.indexOf(site.name)],1)
    if(!touched.some(i=>i>=0))tipOnly++
    trials++
   }
  }
  const station=[{x:0,y:0,r:4,amount:1,pure:true}]
  const p=new TipAfferents({waterHz:11.2,field:area})
  area.update(pose,contacts(rig,station),station)
  p.sample(feet,[0,0],0,{},[1,1])
  for(let j=0;j<water.length;j++)assert.equal(p.grnWater[j],area.activeSites[area.correspondence.water[j]]?11.2:0)
  assert.ok(p.grnSweet.every(v=>v===0))
  p.sample(feet,[0,0],0,{ppk28:true},[1,1])
  assert.ok(p.rank.every(v=>v===0))
  station[0]={...station[0],pure:false,sweetness:1,sucroseMM:500}
  area.update(pose,contacts(rig,station),station)
  p.sample(feet,[0,0],0,{},[0,0])
  for(let j=0;j<sugar.length;j++)assert.equal(+(p.grnSweet[j]>0),area.activeSites[area.correspondence.sweet[j]])
  assert.ok(p.grnWater.every(v=>v===0))
  area.update(pose,[-1,-1],[{...station[0],amount:0}])
  p.sample(feet,[500,500],0,{},[1,1])
  assert.ok(p.rank.every(v=>v===0))
}
assert.ok(tipOnly>0)
console.log('single-tip contacts',trials,'neither lobe wet',tipOnly)
