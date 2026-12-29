import test from 'node:test'
import assert from 'node:assert/strict'
import {CandidateRoom} from '../thirst_circuit/candidate.mjs'
import {prepare} from '../integrated/room_catalog.mjs'
import {saveCandidate,restoreCandidate} from '../thirst_circuit/checkpoint.mjs'
test('The same physical preparation carries its enclosure from initialization through checkpoint restoration',()=>{
  const cfg=prepare('court')
  const old=new CandidateRoom(cfg)
  assert.deepEqual(old.limits,{x:52,y:32,z:38})
  const bounds={x:7.5,y:7.5,z:3}
  const small=()=>({w:new CandidateRoom({...prepare('court'),limits:bounds})})
  const start=small()
  assert.deepEqual(start.w.limits,bounds)
  assert.notEqual(start.w.limits,bounds)
  assert.deepEqual(start.w.staticField.limits,bounds)
  assert.deepEqual(start.w.flies.map(a=>[a.x,a.y,a.z,a.yaw]),old.flies.map(a=>[a.x,a.y,a.z,a.yaw]))
  assert.ok(start.w.flies.every(a=>a.alive&&a.thirstCandidate.circuit.g===old.flies[0].thirstCandidate.circuit.g))
  const restored=restoreCandidate(saveCandidate(start,'room'),small,'room')
  assert.deepEqual(restored.w.limits,bounds)
  assert.equal(restored.w.flies.length,2)
  assert.throws(()=>new CandidateRoom({...cfg,limits:{x:NaN,y:2,z:2}}),/Invalid chamber/)
  assert.throws(()=>new CandidateRoom({...cfg,limits:{x:4,y:2,z:-2}}),/Invalid chamber/)
})
