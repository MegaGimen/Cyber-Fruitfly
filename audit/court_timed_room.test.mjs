import test from 'node:test'
import assert from 'node:assert/strict'
import {CandidateRoom} from '../thirst_circuit/candidate.mjs'
import {prepare} from '../integrated/room_catalog.mjs'
import {makeBank, integrateTimed} from '../thirst_circuit/release_bank.mjs'
import db from '../thirst_circuit/engagement.json' with {type:'json'}
import male from '../reproduction/male.json' with {type:'json'}
import {monitor} from './social_current.mjs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const hz=db.reference.referenceHz
const sum=(x)=>x.reduce((s,v)=>s+v,0)
test('The two live DNa12 cells use the actual packets once and have no hidden graded copy',()=>{
  const w=new CandidateRoom(prepare('orchard'))
  const m=w.flies.find(a=>a.sex==='M'),f=w.flies.find(a=>a.sex==='F')
  const e=m.reproductive.engagement, z=e.terminal, bank=makeBank(2)
  const t=monitor(root,w,m,f,{})
  let seen=0
  for(let k=0;k<45;k++){
    t.before()
    const old=e.engage.slice()
    w.step()
    t.after()
    const q=z.packets
    assert.equal(q.steps,k+1)
    const analog=e.p1Current.slice()
    for(const [key,x] of [['an',e.an],['engage',old]]){
      const row=male.edges[key+'>engage']
      for(let j=0;j<row.length;j+=3){
        const i=row[j+1]
        analog[row[j]]+=x[i]*row[j+2]*male.cells[male.groups[key][i]][2]
      }
    }
    for(let i=0;i<2;i++){
      analog[i]+=z.synaptic[i]
      const actual=sum(q.arrivals[i])/(hz*.01)
      assert.ok(Math.abs(analog[i]+actual-z.asp[i])<1e-10)
      if(actual)seen++
      integrateTimed(bank,i,analog[i],hz,q.arrivals[i])
      for(const key of ['current','vm','count','total','previous','refractory'])
        assert.equal(bank[key][i],z.spiking[key][i],key+' @'+k)
    }
  }
  assert.ok(seen>0)
})
test('Axon cut leaves the corresponding presynaptic cells active, graded control disables all impulses',()=>{
 for(const cut of [{courtTo_engage:true},{filteredASP:true}]){
   const w=new CandidateRoom(prepare('orchard'),{cut})
   const a=w.flies.find(x=>x.sex==='M'), c=a.thirstCandidate.court
   let maximum=0
   for(let i=0;i<33;i++){
     w.step()
     maximum=Math.max(maximum,...c.convergence.output.engage.map(Math.abs))
   }
   const z=a.reproductive.engagement.terminal
   assert.equal(sum(z.packets.events),0)
   assert.equal(sum(z.eventCurrent),0)
   assert.ok(sum(c.convergence.spikes.total)>0)
   if(cut.filteredASP)assert.ok(maximum>0)
   else assert.equal(maximum,0)
 }
})
