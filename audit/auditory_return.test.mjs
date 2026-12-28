import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import net from '../thirst_circuit/auditory.json' with {type:'json'}
import back from '../thirst_circuit/auditory_return.json' with {type:'json'}
import { ReproductiveCircuit } from '../reproduction/oviposition.mjs'
import { bindHearing } from '../thirst_circuit/hearing.mjs'

function prepare() {
  const b=new ReproductiveCircuit()
  const a={brain:{banc:b},thirstCandidate:{},stimulus:{}}
  bindHearing(a)
  return {b,x:a.thirstCandidate.hearing,s:a.stimulus}
}
test('BANC return registry never double-counts a connection or guesses an unknown transmitter',()=>{
  assert.equal(createHash('sha256').update(readFileSync(new URL('../thirst_circuit/auditory.json',import.meta.url))).digest('hex'),back.auditorySha256)
  const seen=new Set(),sum=new Map()
  let unresolved=0,total=0
  for(const [label,links] of Object.entries(back.edges)){
    assert.ok(!net.edges[label])
    const [p,q]=label.split('>')
    for(let i=0;i<links.length;i+=3){
      const id=net.groups[p][links[i+1]],dest=net.groups[q][links[i]],n=links[i+2]
      assert.equal(typeof id,'string')
      assert.equal(typeof dest,'string')
      assert.notEqual(id,dest)
      const key=id+'>'+dest
      assert.ok(!seen.has(key))
      seen.add(key)
      total+=n
      if(!net.cells[id][3])unresolved+=n
      sum.set(dest,(sum.get(dest)??0)+n)
      assert.ok(sum.get(dest)<=back.fullInputs[q][links[i]])
    }
  }
  assert.deepEqual([seen.size,total,unresolved],[424,1530,406])
})
test('One acoustic interval gives exactly one leaky pC1 update, including the signed return current',()=>{
  const {b,x,s}=prepare()
  const dt=.01
  // A physiological preparation to check arithmetic on known currents.
  // No actuator or behavioral state is commanded in the live room.
  b.pC1.fill(.25)
  b.vpo.fill(.3)
  x.rate.parallel.fill(.4)
  const initial=b.pC1.slice()
  const alpha=-Math.expm1(-dt/.065)
  const raw=Float64Array.from(initial,(_,i)=>.1*(i+1))
  for(let i=0;i<initial.length;i++){
    b.u[i]=raw[i]
    b.pC1[i]+=alpha*(Math.tanh(raw[i])-b.pC1[i])
  }
  b.receiveSound(s,{},dt)
  assert.ok(x.input.pC1.some(v=>v>0) && x.hyper.pC1.some(v=>v>0))
  assert.ok(x.pC1Delta.some(v=>v!==0))
  for(let i=0;i<initial.length;i++){
    const e=.275*.005/60*x.input.pC1[i]/10
    const h=.275*.005/60*x.hyper.pC1[i]/10
    const u=(raw[i]*7+60*e-10*h)/(7*(1+e+h))
    const predicted=initial[i]+alpha*(Math.max(0,Math.tanh(u))-initial[i])
    assert.ok(Math.abs(b.pC1[i]-predicted)<1e-14)
  }
  assert.equal(x.steps,10)
})
test('DN feedback and pC1 feedback can be removed separately',()=>{
  function pulse(cut){
    const {b,x,s}=prepare()
    b.vpo.fill(.9)
    b.receiveSound(s,cut,.01)
    return {pc:x.input.pC1.slice(),relay:x.rate.relay.slice(),delta:x.pC1Delta.slice()}
  }
  const intact=pulse({})
  const quiet=pulse({noAuditoryReturns:true})
  assert.ok(quiet.pc.every(v=>v===0)&&quiet.relay.every(v=>v===0))
  assert.ok(intact.pc.some(v=>v>0)&&intact.relay.some(v=>v>0))
  assert.deepEqual(pulse({noDnReturn:true}),quiet)
  const branch=pulse({noPcReturn:true})
  assert.deepEqual(branch.relay,intact.relay)
  assert.deepEqual(branch.pc,quiet.pc)
  assert.deepEqual(branch.delta,quiet.delta)
  assert.deepEqual(intact,pulse({}))
})
