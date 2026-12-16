import fs from 'node:fs'
import {Memory,train,probe,names} from './assay.mjs'
const runs=JSON.parse(fs.readFileSync('results/learning/kc_counts.json'))
const rates=runs.map(row=>Float64Array.from(row,n=>Math.tanh(n/4)))
const out=[]
for(let i=0;i<rates.length;i++)for(let j=0;j<rates.length;j++)if(i!==j)for(const sign of [1,-1]){
 const a=rates[i],b=rates[j],before=probe(new Memory(),a,b)
 const m=train(new Memory(),a,b,sign)
 const after=probe(m,a,b)
 out.push({a:names[i],b:names[j],sign,active:runs[i].filter(x=>x>0).length,shift:sign*(after.delta-before.delta),before:before.delta,after:after.delta})
}
console.log('Expected direction',out.filter(x=>x.shift>0).length,out.length,'correct sign',out.filter(x=>x.after*x.sign>0).length)
console.log(out.slice(0,2))
fs.writeFileSync('results/learning/hybrid.json',JSON.stringify(out,null,2))
