import {exposeFood,odors} from '../learning/experience.mjs'
import {ObstacleWorld} from './barriers.mjs'
import {World} from '../endocrine/life.mjs'
import {scenes} from './catalog.mjs'
export {scenes}
export function create(id,seed,prior=null,swapped=false,initialEnergy=.58){
 const s=scenes[id],w=s.walls?new ObstacleWorld(seed,s.walls,s.variant):new World(seed,'solo')
 w.flies=[];w.serial=0
 if(!Number.isFinite(initialEnergy)||initialEnergy<0||initialEnergy>1)throw RangeError('初始能量越界')
 w.addFly(-12,0,'M',0,initialEnergy)
 w.wind=s.wind||0
 if(s.peer)w.addFly(14,6,'F',Math.PI,.72)
 if(s.memory)exposeFood(w,s.food,swapped?odors.slice().reverse():odors,prior)
 else for(const f of s.food||[])w.addFood(...f)
 for(const patch of s.water||[])w.addWater(...patch)
 if(s.lure)w.lure={x:s.lure[0],y:s.lure[1]}
 // A moving stimulus is part of the environment. No object coordinates
 // or trajectory parameters enter a motor component.
 if(s.moving)w.drift=t=>({x:18*Math.cos(.78*t),y:13*Math.sin(.78*t),z:1.65+Math.sin(1.35*t)})
 return w
}
