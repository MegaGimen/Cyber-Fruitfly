import {World} from './life.mjs'
import assert from 'node:assert/strict'
for(let i=0;i<16;i++){
 const w=new World(6203+71*i,'empty')
 w.flies=[];w.serial=0
 for(const sex of ['M','F'])w.addFly(64*w.rand()-32,36*w.rand()-18,sex,w.rand()*Math.PI*2,.21+.42*w.rand())
 for(let j=0;j<3;j++)w.addFood(74*w.rand()-37,42*w.rand()-21,2.4,w.rand())
 const start=w.flies.map(a=>[a.x,a.y,a.yaw,a.e])
 for(let k=0;k<4500;k++){
   if(k===1230)w.loom(w.flies[0].x,w.flies[0].y)
   w.step()
   for(const a of w.flies)assert.ok([a.x,a.y,a.z,a.e,...Object.values(a.command)].every(Number.isFinite))
 }
 console.log(JSON.stringify({seed:6203+71*i,start,...w.count,intake:w.flies.slice(0,2).map(a=>a.foodIntake)}))
}
