import {branches,Memory,episode,encode,receptor,names} from './memory.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
// Diagnostic only. Gradients never enter the behavior or weight update.
const output=[]
for(const withFeedback of [false,true])for(const name of names)for(const target of [-1,1]){
 const m=new Memory(),kc=encode(receptor(name))
 const {value,approach,avoid}=m.read(kc),total=.012+approach+avoid
 const loss=()=>.5*(m.read(kc).value-target)**2
 const l0=loss(),descent=[],eps=1e-5
 let maxDiff=0
 for(let j=0;j<4;j++){
   const sign=j<2?1:-1
   for(const [k,{w,i}] of branches[j].entries()){
     const grad=(value-target)*kc[i]*w*(sign-value)/total
     descent.push(-grad)
     if(kc[i]>0){
       m.g[j][k]=1+eps;const plus=loss()
       m.g[j][k]=1-eps;const minus=loss()
       m.g[j][k]=1
       maxDiff=Math.max(maxDiff,Math.abs(grad-(plus-minus)/(2*eps)))
     }
   }
 }
 episode(m,kc,target,{feedback:!withFeedback})
 const delta=m.g.flatMap(row=>Array.from(row,x=>x-1))
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
 const cosine=dot(descent,delta)/Math.sqrt(dot(descent,descent)*dot(delta,delta))
 assert(maxDiff<1e-8)
 output.push({withFeedback,name,target,maxDiff,cosine,loss_before:l0,loss_after:loss(),changed:delta.filter(x=>x!==0).length})
}
console.log('cosine mean',output.reduce((s,v)=>s+v.cosine,0)/output.length,'loss falls',output.filter(t=>t.loss_before>t.loss_after).length,'maxDiff',Math.max(...output.map(t=>t.maxDiff)))
fs.writeFileSync('results/learning/credit.json',JSON.stringify(output,null,2))
