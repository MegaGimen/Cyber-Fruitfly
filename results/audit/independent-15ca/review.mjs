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
function flight(cut) {
 const cfg=diskLab({rv:20});cfg.limits={x:52,y:32,z:38}
 const w=new CandidateRoom(cfg,{cut}),a=w.flies[0],h=sha()
 let z=0,stroke=0,wingCS=0,airMs=0
 for(let i=0;i<600;i++){
  w.step()
  const cs=a.thirstCandidate.wingPower.wingCS
  wingCS=Math.max(wingCS,...cs);stroke=Math.max(stroke,a.body.stroke);z=Math.max(z,a.z);if(a.thorax.air.airborne)airMs+=10
  h.update(JSON.stringify([a.x,a.y,a.z,a.yaw,a.body.stroke,...cs,...a.body.calcium]))
 }
 return {cut,z,stroke,wingCS,airMs,trace:h.digest('hex')}
}
function mouth(scene,ticks,seed){
 const cfg=prepare(scene);if(seed!=null)cfg.seed=seed
 const w=new CandidateRoom(cfg),a=w.flies[0],before=a.thermal.water
 const observations={};let cropPeakNL=0,firstWaterIntakeMs=null,lastWaterIntakeMs=null
 const dishes=w.food.map(f=>({pure:f.pure,molarity:f.molarity,minDistanceToCenter:1e6,visits:0,longestVisitMs:0,currentMs:0}))
 function observe(key,v){if(v)observations[key]=(observations[key]||0)+10}
 for(let i=0;i<ticks;i++){
  const prev=a.stats.waterNL;w.step()
  const s=a.stimulus,m=a.brain.mouth
  const wet=Math.max(...s.waterLips)>.05,sweet=Math.max(...s.tarsal)>.05
  const opened=(m.lab[0]+m.lab[1])*.5>.15
  observe('waterLipSignal',wet);observe('legacyWaterLip',s.waterLips>.05);observe('sugarFootSignal',sweet);observe('legacySugarFoot',s.tarsal>.05)
  observe('physicalLip',Math.max(...s.lipTouch)>0)
  observe('labOpenWithWaterLip',opened&&wet);observe('legacyOpen',((m.labL??0)+(m.labR??0))*.5>.15)
  observe('waterFootSignal',s.waterFoot>.05);observe('labOpenWithSugarLip',opened&&s.sweet>.05)
  if(a.stats.waterNL>prev){firstWaterIntakeMs??=w.ms;lastWaterIntakeMs=w.ms}
  cropPeakNL=Math.max(cropPeakNL,a.digest.crop*mealNL)
  w.food.forEach((f,j)=>{const d=dishes[j],r=Math.hypot(a.x-f.x,a.y-f.y);d.minDistanceToCenter=Math.min(r,d.minDistanceToCenter)
   if(r<=f.r+4 && a.z<1){if(!d.currentMs)d.visits++;d.currentMs+=10;d.longestVisitMs=Math.max(d.longestVisitMs,d.currentMs)}else d.currentMs=0})
 }
 return {scene,seed:cfg.seed,ticks,waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,initialWater:before,endWater:a.thermal.water,cropPeakNL,firstWaterIntakeMs,lastWaterIntakeMs,observationsMs:observations,dishes}
}
save('control',flight({}));save('reportedCut',flight({wingFeedback:true}));save('airCut',flight({airFeedback:true}))
save('pool6',mouth('pool',600))
save('4119_60s',mouth('thirstSolo',6000,4119))
