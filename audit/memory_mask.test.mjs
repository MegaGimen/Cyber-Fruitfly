import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CandidateRoom, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
import { integrateDirection } from '../thirst_circuit/direction.mjs'
import { scene } from '../survival3/layout.mjs'
import map from '../thirst_circuit/direction.json' with { type:'json' }
import mb from '../learning/mushroom.json' with { type:'json' }

const leg = UNIFIED_G.nodes.filter(n=>n.type==='LgAG2').map(n=>n.bodyId)
const sample = () => {
  const w=new CandidateRoom(scene(1,1,'normal'))
  w.step()
  const a=w.flies[0], m=a.memory, d=a.thirstCandidate.direction
  m.kc.fill(.07)
  m.antennae.common.fill(.06)
  m.antennae.generation++
  let reads=0
  const old=m.mb.read.bind(m.mb)
  m.mb.read=(...args)=>{ reads++; return old(...args) }
  const advance=cut=>{ integrateDirection(a,cut); return reads }
  return {m,d,advance}
}
test('Unrelated body lesions leave the cadence of sampled memory intact',()=>{
  const {m,d,advance}=sample()
  assert.equal(advance({}),2)
  const first=d.real.rate.learnt.slice()
  assert.ok(first.some(x=>x>0))
  for(const weights of m.mb.g) weights.fill(0.5)
  for(const cut of [{bodyIds:leg},{bodyIds:new Set(leg)},{bodyIds:[]},{atGRN:true},{}]){
    assert.equal(advance(cut),2)
    assert.deepEqual(d.real.rate.learnt, first)
  }
  m.antennae.generation++
  assert.equal(advance({bodyIds:leg}),4)
  assert.deepEqual(d.real.rate.learnt,first.map(x=>x/2))
})
test('KC, MBON and APL edits and reconnections are observed between antenna samples',()=>{
  const {d,advance}=sample()
  const ids=new Set(leg),cut={bodyIds:ids}
  assert.equal(advance(cut),2)
  const initial=d.real.rate.learnt.slice()
  const [address,type]=map.cells.learnt[0]
  ids.add(address)
  assert.equal(advance(cut),4)
  assert.equal(d.real.rate.learnt[0],0)
  assert.equal(d.reference.rate.learnt[0],0)
  assert.equal(advance({bodyIds:[...ids].reverse()}),4)
  ids.delete(address)
  assert.equal(advance(cut),6)
  assert.deepEqual(d.real.rate.learnt,initial)
  assert.equal(advance({[type]:true}),8)
  assert.equal(d.real.rate.learnt[0],0)
  assert.equal(advance({bodyIds:[map.cells.apl[0][0]]}),10)
  assert.equal(d.real.rate.apl[0],0)
  assert.equal(advance({bodyIds:mb.ids.kc}),12)
  assert.ok(d.real.rate.learnt.every(x=>!x))
  assert.ok(d.reference.rate.apl.every(x=>!x))
  assert.equal(advance({KCtoMBON32:true}),14)
  assert.ok(d.real.kcDrive.every(x=>!x))
  assert.equal(advance({}),16)
  assert.deepEqual(d.real.rate.learnt,initial)
  assert.ok(d.real.kcDrive.some(x=>x>0))
})
