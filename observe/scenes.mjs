import {box,ObstacleWorld} from './barriers.mjs'
import {World} from '../endocrine/life.mjs'
export const scenes=[
 {name:'视觉暗点',lure:[18,-6]},
 {name:'单侧果香',food:[[23,6]]},
 {name:'双侧果香',food:[[18,17],[18,-17]]},
 {name:'同伴相遇',peer:true},
 {name:'空白对照'},
 {name:'同伴与食源',peer:true,food:[[0,4],[31,-13]]},
 {name:'矮墙后水果',food:[[23,6]],walls:[box(0,0,10,2.5)]},
 {name:'高墙后水果',food:[[23,6]],walls:[box(0,0,10,10)]},
 {name:'双墙后水果',food:[[23,6]],walls:[box(-1,-5,11,3),box(10,8,11,5)]},
 {name:'矮墙无视觉',food:[[23,6]],walls:[box(0,0,10,2.5)],variant:'passive'}
]
export function create(id,seed){
 const s=scenes[id],w=s.walls?new ObstacleWorld(seed,s.walls,s.variant):new World(seed,'solo')
 w.flies=[];w.serial=0
 w.addFly(-12,0,'M',0,.58)
 if(s.peer)w.addFly(14,6,'F',Math.PI,.72)
 for(const f of s.food||[])w.addFood(...f)
 if(s.lure)w.lure={x:s.lure[0],y:s.lure[1]}
 return w
}
