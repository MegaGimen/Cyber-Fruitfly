import {create} from './scenes.mjs'
import assert from 'node:assert/strict'
for(const key of ['escape','flight','smell','walk']){
 for(const seed of [495,42,137,71,19,606,303,911,10,202]){
  const w=create(6,seed),a=w.flies[0]
  w.cut[key]=true
  let maxZ=0,firstMeal=null
  for(let k=1;k<=1200;k++){
   w.step();maxZ=Math.max(a.z,maxZ)
   if(!firstMeal&&a.foodIntake>.01)firstMeal=k/100
  }
  const {over,around,top=0,collisions}=w.stats[0]
  if(key==='flight')assert.equal(maxZ,0)
  console.log(JSON.stringify({seed,key,maxZ,firstMeal,over,around,top,collisions,intake:a.foodIntake}))
 }
}
