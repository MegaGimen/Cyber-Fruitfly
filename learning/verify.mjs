import {Memory,train,probe,choices,profile,kc,encode,episode,names,rng,perturb,walk} from './assay.mjs'
import {E,silence,expose} from './memory.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const dir='results/learning/'
const [A,B]=kc
const raw={feedback:true}
function record(m,label,trainSign,cut={},a=profile[0],b=profile[1]){
 const p=probe(m,encode(a),encode(b),cut)
 const before=JSON.stringify(m.g),counts=choices(m,a,b,48,cut,4073)
 assert.equal(before,JSON.stringify(m.g))
 const rec={label,sign:trainSign,...p,...counts,changed:m.changes().reduce((s,t)=>s+t.n,0)}
 console.log(label,counts.A,counts.B,counts.noChoice,p.delta.toFixed(4),rec.changed)
 return rec
}
const conditions=[]
const baseline=record(new Memory(),'naive',0);conditions.push(baseline)
for(const sign of [-1,1]){
 const paired=train(new Memory(),A,B,sign)
 const tag=sign<0?'aversive':'appetitive'
 const test=record(paired,tag,sign);conditions.push(test)
 assert(sign*(test.delta-baseline.delta)>0)
 const dan=sign<0?{ppl:true}:{pam:true}
 for(const [label,opts,delay] of [['blocked',dan,.1],['no_trace',{trace:true},.1],['DA_before',{},-1],['delayed',{},5],['frozen',{frozen:true},.1]]){
   const m=train(new Memory(),A,B,sign,3,{...raw,...opts},delay)
   const result=record(m,tag+'_'+label,sign);conditions.push(result)
   assert(Math.abs(result.delta-baseline.delta)<1e-5)
 }
 const retrieval=record(paired,tag+'_read_cut',sign,{read:true});conditions.push(retrieval)
 assert.equal(retrieval.delta,0)
 const blank=new Memory();blank.g=paired.g.map(x=>new Float64Array(x))
 const restored=record(blank,tag+'_weights_only',sign)
 assert.equal(restored.index,test.index);assert.equal(restored.delta,test.delta)
 conditions.push(restored)
 for(const x of blank.g)x.fill(1)
 assert.equal(probe(blank,A,B).delta,baseline.delta)
 const swapped=record(train(new Memory(),B,A,sign),tag+'_swapped',sign)
 conditions.push(swapped)
 assert(sign*(swapped.delta-baseline.delta)<0)
}
const timing=[]
for(const t of [-2,-1,-.1,0,.1,.25,.5,1,2,5]){
 const m=train(new Memory(),A,B,-1,1,raw,t)
 timing.push({delay:t,shift:probe(m,A,B).delta-baseline.delta})
}
const reversal=[]
for(const feedbackCut of [true,false]){
 const m=new Memory(),cut={feedback:feedbackCut}
 for(const phase of ['acquire','reverse','extinguish']){
  for(let i=1;i<=6;i++){
   if(phase==='acquire')train(m,A,B,-1,1,cut)
   if(phase==='reverse')train(m,B,A,-1,1,cut)
   if(phase==='extinguish')train(m,A,B,0,1,cut)
   reversal.push({feedback:!feedbackCut,phase,i,...probe(m,A,B),loss:m.changes().map(x=>x.loss)})
  }
  conditions.push(record(m,(feedbackCut?'local_':'feedback_')+phase,0))
 }
}
const val=phase=>reversal.find(t=>t.feedback&&t.phase===phase&&t.i===6)
assert(val('acquire').delta<0 && val('reverse').delta>0)
assert(Math.abs(val('extinguish').delta)<Math.abs(val('reverse').delta))
const shared=profile[0].map((x,i)=>x*profile[1][i]>0)
const common=profile.slice(0,2).map(x=>x.map((v,i)=>shared[i]?v:0))
const unseen=[]
for(let i=2;i<names.length;i++)for(let j=i+1;j<names.length;j++){
 const p=probe(new Memory(),kc[i],kc[j])
 for(const [a,b,ord] of [[i,j,1],[j,i,-1]])for(const s of [-1,1]){
  const m=train(new Memory(),kc[a],kc[b],s)
  const resp=probe(m,kc[i],kc[j])
  unseen.push({i,j,ord,s,shift:(resp.delta-p.delta)*s*ord,
    overlap:kc[a].reduce((k,x,l)=>k+Number(x>0&&kc[b][l]>0),0)})
 }
}
console.log('unseen shifts expected direction',unseen.filter(x=>x.shift>0).length,unseen.length)
const all={conditions,timing,reversal,unseen}
fs.writeFileSync(dir+'tests.json',JSON.stringify(all,null,2))
