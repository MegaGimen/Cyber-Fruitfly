import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=f=>import(pathToFileURL(resolve(f+'.mjs')))
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {prepare}=await load('integrated/room_catalog')
const {mealNL}=await load('endocrine/hydration')
const out={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),script:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex')}
function run(cut){
 const cfg=prepare('thirstSolo')
 cfg.seed=4119
 const w=new CandidateRoom(cfg,{cut}),a=w.flies[0]
 const before=w.food.map(f=>f.amount)
 const visits=w.food.map(f=>({pure:f.pure,longestMs:0,current:0,n:0,lipMs:0}))
 const initial=a.thermal.water
 let first=null
 for(let k=0;k<6000;k++){
  w.step()
  if(a.stats.waterNL>0)first??=w.ms
  for(const [j,f] of w.food.entries()){
   const v=visits[j]
   if(a.z<1&&Math.hypot(a.x-f.x,a.y-f.y)<=f.r+4){
    if(!v.current)v.n++
    v.current+=10
    v.longestMs=Math.max(v.current,v.longestMs)
   }else v.current=0
   if(a.jaw.last?.hit.includes(j))v.lipMs+=10
  }
 }
 const drawn=w.food.map((f,i)=>(before[i]-f.amount)*mealNL)
 return {cut,visits,ms:w.ms,first,initial,water:a.thermal.water,waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,drawn,residual:a.digest.volume*mealNL}
}
for(const [name,cut] of [['intact',{}],['off',{noLaunchCourt:true}]]){
 out[name]=run(cut)
 writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n')
 console.log(name,out[name])
 globalThis.gc?.()
}
