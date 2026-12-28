// Deliberately do not import native_node: this is the supported solo path.
import test from 'node:test'
import assert from 'node:assert/strict'
import {CandidateRoom} from '../thirst_circuit/candidate.mjs'
import {restoreCandidate,saveCandidate}from '../thirst_circuit/checkpoint.mjs'
import {scene} from '../survival3/layout.mjs'
import {preparedGraph}from '../unified/rivals.mjs'
test('a solitary fly restores without loading the peer graph or losing flight and visual bindings',()=>{
  const make=()=>({w:new CandidateRoom(scene(1,1,'normal'))})
  assert.throws(()=>preparedGraph(),/MaleCNS/)
  const first=make()
  for(let i=0;i<7;i++)first.w.step()
  const saved=saveCandidate(first,'solo')
  const second=restoreCandidate(saved,make,'solo')
  const b=second.w.flies[0].brain
  assert.equal(b.wings.ltct,b.environment.flight)
  assert.ok(Object.hasOwn(b.environment.flight,'afferents'))
  assert.ok(Object.hasOwn(b.environment.flight.maintenance,'add'))
  const state=s=>{
    s.w.step()
    const a=s.w.flies[0],f=a.brain.environment.flight
    return [a.x,a.y,a.z,a.yaw,a.body.stroke,a.brain.legs.tangent.slice(),f.extraProjection.steps,f.oct.slice(),f.drive.slice()]
  }
  for(let i=0;i<26;i++)assert.deepEqual(state(first),state(second))
  assert.throws(()=>preparedGraph(),/MaleCNS/)
})
