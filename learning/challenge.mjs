import {Memory,train,choices,kc,profile,names,probe} from './assay.mjs'
import fs from 'node:fs'
const batch=[]
for(const sign of [-1,1]){
 const m=train(new Memory(),kc[0],kc[1],sign,1)
 batch.push({a:names[0],b:names[1],sign,rounds:1,...choices(m,profile[0],profile[1],48,{},4073)})
}
for(const [i,j] of [[2,3],[4,5],[6,7],[8,9]]){
 for(const sign of [0,1,-1]){
  const m=train(new Memory(),kc[i],kc[j],sign)
  batch.push({a:names[i],b:names[j],sign,rounds:3,...choices(m,profile[i],profile[j],24,{},829)})
 }
}
console.table(batch)
fs.writeFileSync('results/learning/challenge.json',JSON.stringify(batch,null,2))
