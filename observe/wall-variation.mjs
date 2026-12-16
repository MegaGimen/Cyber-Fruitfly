import {run} from './wall-test.mjs'
import assert from 'node:assert/strict'
for(let i=0;i<24;i++){
 const height=[2.5,5,7.5,10][i%4],span=[6,14,22][Math.floor(i/4)%3],x=i<12?-2:6
 const fruit=[23,i%3===0?-6:4]
 for(const v of ['visual','edge','passive']){
   const r=run(3600+i,v,height,span,12,x,fruit)
   assert.ok(Number.isFinite(r.maxZ))
   console.log(JSON.stringify(r))
 }
}
