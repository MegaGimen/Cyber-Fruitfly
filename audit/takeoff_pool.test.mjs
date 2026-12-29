import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tdtContraction,singleImpulse} from '../thirst_circuit/tdt.mjs'
import {JumpMuscle} from '../motor/jump.mjs'
import {Stance} from '../radial/stance.mjs'
import {takeoffState,gfcPool,rotatorInput} from '../thirst_circuit/takeoff.mjs'
import {vector,side} from '../motor/connect.mjs'
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' differs from '+y)
const read=(k)=>readFileSync(new URL('../'+k,import.meta.url),'utf8')

test('the sealed reference and local transduction coincide until thoracic convergence',()=>{
  const section=s=>s.slice(s.indexOf('const { contact, previous, buf, loom, flow } = this'),s.indexOf("P['long>gfc'](")).replace(/\s/g,'')
  const ref=section(read('motor/flight.mjs'))
  assert.ok(ref.length>3700)
  assert.equal(section(read('thirst_circuit/flight_inputs.mjs')),ref)
})
test('one sample of tarsal and proprioceptive input, shared identities, fixed output pool',()=>{
  const wings={buf:{gfc:vector('gfc')},gfc:vector('gfc'),contact:new Float64Array(12).fill(.4)}
  const legs={sense:new Float64Array(18).fill(.2)}
  const q=takeoffState(),upper=new Float64Array(4).fill(.75)
  const fly={brain:{wings,environment:{flight:{upper}}},thirstCandidate:{wingPower:{takeoff:q}}}
  gfcPool(fly,wings,legs,{},null)
  assert.ok(Math.max(...q.touch)>0&&Math.max(...q.elevator)>0&&Math.max(...q.proprioception)>0)
  assert.ok(Math.max(...wings.gfc)>0)
  const legsIn=vector('legMN')
  rotatorInput(fly,{},legsIn)
  close(legsIn.reduce((x,y)=>x+y),.75*128+wings.gfc.reduce((x,y,j)=>{
    const d=JSON.parse(read('motor/jump-map.json')),e=d.edges['gfc>rotator']
    for(let i=0;i<e.length;i+=3) if(e[i+1]===j)x+=y*e[i+2]
    return x
  },0))
  gfcPool(fly,wings,legs,{GFC2:true},null)
  assert.ok(wings.gfc.every(x=>x===0))
  rotatorInput(fly,{upperRotators:true},legsIn.fill(0))
  assert.ok(legsIn.every(x=>x===0))
  assert.deepEqual([...side.jump],[1,0])
})
test('muscle pulse without load, physical left vs right, isolated pulse and NMJ block',()=>{
  const mech={tdt:new JumpMuscle(),foot:1,stance:new Stance()}
  mech.stance.compute=()=>{}
  const drive={capacity:1,twitch:[0,0]},m=mech.tdt
  const dt=.01,mass=.98462147
  const step=(l,r,block=false)=>{drive.twitch=[l,r];return tdtContraction({},mech,drive,block,dt,mass)}
  mech.stance.contact=[0,1]
  assert.equal(step(.23,0),0)
  assert.deepEqual(m.spikes,[1,0])
  assert.ok(m.activation[0]>0&&m.activation[1]===0)
  assert.equal(step(.9,0),0)
  close(step(0,.1),singleImpulse/mass)
  assert.deepEqual(m.spikes,[1,1])
  assert.equal(step(0,0),0)
  assert.equal(step(1,1,true),0)
  assert.deepEqual(m.spikes,[1,1])
  step(0,0)
  mech.stance.contact=[1,1]
  close(step(.3,.3),266.9876017178719/mass)
  assert.equal(step(.3,.3),0)
  assert.deepEqual(m.spikes,[2,2])
})
