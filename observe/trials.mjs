import {create,scenes} from './scenes.mjs'
import {box,hit} from './barriers.mjs'
import {Timeline} from './history.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const b=box(0,0,10,2.5)
assert.equal(hit(-12,0,1,0,b),10.5)
assert.equal(hit(-12,14,1,0,b),Infinity)
const history=new Timeline(create(6,495))
for(let i=0;i<200;i++)history.advance()
const latest=history.sample(0,false);history.seek(0)
assert.equal(history.sample(0,false).walls[0].over,0)
assert(latest.walls[0].over===1)
const runs=[]
for(const i of [1,6,7,8,9])for(const seed of [495,42,137,71,19,606,303,911,10,202]){
 const w=create(i,seed),a=w.flies[0]
 let clearance,firstMeal=null,maxZ=0,peak=0,atMeal
 for(let k=0;k<1200;k++){
   w.step()
   maxZ=Math.max(maxZ,a.z);peak=Math.max(peak,a.brain.gf)
   if(firstMeal===null&&a.foodIntake>.01){
     firstMeal=(k+1)/100
     atMeal=w.stats?.map(t=>[t.over,t.around,t.top||0,t.collisions])||[]
   }
 }
 const r={i,scene:scenes[i].name,seed,firstMeal,atMeal,maxZ,peak,intake:a.foodIntake,
          walls:w.stats?.map(t=>[t.over,t.around,t.top||0,t.collisions,t.minClearance])||[]}
 if(i===7)assert.equal(r.walls[0][0],0)
 runs.push(r)
 console.log(JSON.stringify(r))
}
