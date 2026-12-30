import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load = f=>import(pathToFileURL(resolve(f+'.mjs')))
const {CandidateRoom} = await load('thirst_circuit/candidate')
const {diskLab}=await load('radial/disk')
const {prepare}=await load('integrated/scenes')
const {mealNL}=await load('endocrine/hydration')
const sha=()=>createHash('sha256')
const result={gitHead:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harness:sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),node:process.version}
const save=(key,obj)=>{result[key]=obj;console.log(key,JSON.stringify(obj));writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');globalThis.gc?.()}
const {attachPlatform}=await load('thirst_circuit/platform')
function release(){
 const cfg=diskLab({rv:20});cfg.limits={x:52,y:32,z:38}
 const w=new CandidateRoom(cfg),a=w.flies[0];attachPlatform(w,19)
 let air=null,supportStart=null,supportMs=0,msWithReaction=0,wingStop=null,count=0,prev=false
 for(let j=0;j<700;j++){
  w.step()
  if(a.thorax.air.airborne){air??=w.ms;if(!prev)count++}
  prev=a.thorax.air.airborne
  if(air && a.physical.support){supportStart??=w.ms;supportMs+=10}
  if(air && a.mech.stage.impulse>0)msWithReaction+=10
  if(air && a.body.stroke<.01)wingStop??=w.ms
 }
 return {air,supportStart,supportMs,msWithReaction,wingStop,count}
}
function pool(x){
 const cfg=prepare('pool');cfg.food[0].x=x
 const w=new CandidateRoom(cfg),a=w.flies[0]
 let lastWet=null,lastOpen=null,firstWet=null,lipMs=0,lastIntake=null
 for(let i=0;i<300;i++){
  const old=a.stats.waterNL
  w.step()
  if(Math.max(...a.stimulus.waterLips)>.05){firstWet??=w.ms;lastWet=w.ms;lipMs+=10}
  if(a.brain.mouth.open>.05)lastOpen=w.ms
  if(a.stats.waterNL>old)lastIntake=w.ms
 }
 return {x,firstWet,lastWet,lastOpen,lastIntake,lipMs,waterNL:a.stats.waterNL,foodNL:a.stats.foodNL}
}
function hunger(scene){
 const w=new CandidateRoom(prepare(scene)),a=w.flies.find(f=>f.sex==='F')||w.flies[0]
 const b=a.brain, use=new Set()
 let val=b.hunger
 Object.defineProperty(b,'hunger',{configurable:true,get(){use.add(new Error().stack.split('\n')[2].replace(process.cwd(),'.').trim());return val},set(v){val=v}})
 for(let j=0;j<60;j++)w.step()
 return {scene,sex:a.sex,receiveSound:typeof b.banc?.receiveSound,reads:[...use]}
}
for (const scene of ['court','thirstSolo'])save(scene,hunger(scene))
save('stage',release())
for (const x of [1,2,3,4,5])save('poolX'+x,pool(x))
