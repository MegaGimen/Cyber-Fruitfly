import {World} from './life.mjs'
let w=new World()
for(let i=0;i<2800;i++){
 w.step()
 if(i%100===0)console.log(i/100,w.flies.slice(0,2).map(a=>[a.mode,...[a.x,a.y,a.e,a.z,a.brain.hunger,a.brain.goal,a.brain.mn,a.brain.songMotor,a.brain.vpo,a.brain.ovi,a.brain.oviIN].map(v=>v.toFixed(2))].join(' ')).join(' | '))
}
console.log(w.count)
