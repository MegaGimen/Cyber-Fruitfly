import {ObstacleWorld,box} from './barriers.mjs'
export function run(seed,variant,height,span=10,seconds=12,x=0,fruit=[23,6]){
 const w=new ObstacleWorld(seed,[box(x,0,span,height)],variant)
 w.flies=[];w.serial=0
 const a=w.addFly(-12,0,'M',0,.58)
 w.addFood(...fruit)
 let maxZ=0,peak=0,firstMeal=null
 for(let k=0;k<seconds*100;k++){
  w.step()
  maxZ=Math.max(maxZ,a.z);peak=Math.max(peak,a.brain.gf)
  if(firstMeal===null&&a.foodIntake>.01)firstMeal=+(w.t.toFixed(2))
 }
 const {over,around,collisions,minClearance,top=0}=w.stats[0]
 return {seed,variant,height,span,x,fruit,over,around,top,collisions,minClearance,peak,maxZ,firstMeal,intake:a.foodIntake}
}
if(import.meta.url.endsWith('/'+process.argv[1].split('/').pop())&&process.argv[1].endsWith('wall-test.mjs')){
 for(const h of [2.5,6])for(const v of ['passive','edge','visual','loomOnly'])console.log(JSON.stringify(run(495,v,h)))
}
