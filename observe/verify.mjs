import {create,scenes} from './scenes.mjs'
import assert from 'node:assert/strict'
for(let i=0;i<scenes.length;i++){
 const w=create(i,495),a=w.flies[0]
 const p=[a.x,a.y,a.z],silent=create(i,495),b=silent.flies[0]
 for(const f of silent.flies)f.brain.output=()=>({thrust:0,lift:0,yaw:0,grip:0,pump:0,groom:0,wing:0,open:0,ovipositor:0,release:0})
 let max=0,steps=0
 const sense=w.sense.bind(w)
 w.sense=f=>{if(f===a)steps++;return sense(f)}
 for(let k=0;k<1000;k++){w.step();silent.step();max=Math.max(max,a.z)}
 assert.equal(steps,1000);assert.deepEqual([b.x,b.y,b.z],p)
 console.log(scenes[i].name,steps,'max_z_mm',max.toFixed(3),'airborne',w.count.takeoffs,'path_mm',a.dist.toFixed(2),'silenced',b.dist)
}
