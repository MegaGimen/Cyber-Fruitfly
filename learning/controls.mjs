import {sensoryTrain} from './sensory.mjs'
import {Memory,profile,kc,probe,train,choices,encode,episode,names} from './assay.mjs'
import data from './mushroom.json' with {type:'json'}
import fs from 'node:fs'
import assert from 'node:assert/strict'
const [a,b]=kc,base=probe(new Memory(),a,b).delta
const results=[]
for(const us of ['sugar','shadow'])for(const cut of [{},us==='sugar'?{MN9:true}:{escape:true},{da:true}]){
 const m=sensoryTrain(a,us,cut)
 const diff=probe(m,a,b).delta-base
 const r={us,cut,diff,...choices(m,profile[0],profile[1],24)}
 console.log(r);results.push(r)
 if(Object.keys(cut).length)assert.equal(diff,0)
 else assert(us==='sugar'?diff>0:diff<0)
}
// Exclude receptors where either panel member lacks a measurement.
const mask=data.odor[names[0]].map((x,i)=>x!=null&&data.odor[names[1]][i]!=null)
const [x,y]=profile.slice(0,2).map(r=>encode(r.map((v,i)=>mask[i]?v:0)))
const ctrl=probe(new Memory(),x,y).delta
for(const sign of [1,-1]){
 const m=train(new Memory(),x,y,sign)
 const diff=probe(m,x,y).delta-ctrl
 console.log('shared',mask.filter(Boolean).length,sign,diff)
 results.push({mask:mask.filter(Boolean).length,sign,diff})
 assert(diff*sign>0)
}
fs.writeFileSync('results/learning/sensory.json',JSON.stringify(results,null,2))
