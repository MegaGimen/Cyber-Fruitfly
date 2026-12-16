// Paired, deterministic assays. The controller and its parameters are unchanged.
import {create} from '../observe/scenes.mjs'
import {Brain,dt,W,H} from './brain.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=new URL('../results/fasting/',import.meta.url)
fs.mkdirSync(dir,{recursive:true})
const save=(name,rows)=>{
 const keys=Object.keys(rows[0])
 fs.writeFileSync(new URL(name+'.csv',dir),[keys.join(','),...rows.map(row=>keys.map(k=>typeof row[k]==='number'?+row[k].toFixed(7):row[k]).join(','))].join('\n')+'\n')
}
assert.equal(dt,.01)
const ids=[495,42,137,71,19,606,303,911,10,202],history=[],summary=[],placement=[]
// Keep the forward-only condition (including placements beyond the walls).
// Compare at the same distance with and without rim touch. The aim is always
// the smallest change in bearing which keeps the entire disk inside the arena.
function place(a,condition){
 for(let deg=0;deg<=180;deg++)for(const sign of [1,-1]){
  const angle=a.yaw+sign*deg*Math.PI/180
  const x=a.x+10*Math.cos(angle),y=a.y+10*Math.sin(angle)
  const inside=Math.abs(x)<=W-5.8&&Math.abs(y)<=H-5.8
  if(inside||condition==='forward')return {x,y,inside,deflection:deg*sign}
 }
 throw Error('No feasible placement')
}
for(const condition of ['forward','bounded','rim'])for(const seed of ids){
 const w=create(1,seed),a=w.flies[0]
 w.rimTouch=condition==='rim'
 let crossing=null,spent=0,at5=0,food
 for(let i=1;i<=7500;i++){
  if(i===501)w.food=[]
  if(i===6501){
   food=place(a,condition)
   assert(Math.abs(Math.hypot(a.x-food.x,a.y-food.y)-10)<1e-9)
   w.addFood(food.x,food.y)
  }
  const e0=a.e,meal0=a.foodIntake
  w.step()
  const {h,brain:b}=a
  const body=a.body
  const work=Math.min(1.085,(body.left+body.right)*body.frequency/436)**3
  const demand=dt*.0066*(1+.1*body.legWork+5*work)
  spent+=demand
  assert(Math.abs(a.e-e0-(a.foodIntake-meal0)+demand)<1e-12)
  assert(Math.abs(a.e-(.58+a.foodIntake-spent))<1e-9)
  if(i===500)at5=a.foodIntake
  if(i>500&&i<=6500){
   assert.equal(at5,a.foodIntake)
   if(crossing===null&&b.hunger>=.5)crossing=i*dt
  }
  if(condition==='rim'&&i%10===0)history.push({seed,t:i*dt,energy:a.e,ingested:a.foodIntake,gut:a.gut,protein:a.protein,insulin:h.insulin,AKH:h.akh,tyramine:h.tyramine,Dh31:h.dh31,sNPFR:b.snpfr,AKHR:b.akhr,TyrR:b.tyrR,hunger:b.hunger,DM1:b.pn,MN9:b.mn,speed:a.speed,height:a.z,glucose:a.endocrine.glucose,ipc:a.endocrine.ipc.reduce((s,x)=>s+x,0)/16,crop:a.digest.crop,taRatio:.7+.3*h.tyramine,rate:a.burn})
 }
 const row={seed,at5,crossing,refed:a.foodIntake-at5,finalHunger:a.brain.hunger}
 assert(crossing!==null&&at5>0)
 if(condition==='rim')summary.push(row)
 placement.push({condition,...row,...food})
}
save('placement',placement);save('history',history);save('seeds',summary);console.table(summary)
// Isolate tyramine. All upstream nutrients, all other neuromodulators, stimulus,
// initial conditions and duration are fixed; no movement or hormone feedback.
const blank={left:.06,right:.046,social:.51,sweet:0,pixels:[89,90,91,92,93,94],expansion:0,pressure:0,touch:.8,sound:0,texture:0,dust:0,wallL:0,wallR:0,front:0,noise:0,diffuse:0,foot:1}
const rows=[]
for(const tyramine of [0,.25,.50,.75,1]){
 const b=new Brain('M')
 const h={insulin:.5,akh:.35,tyramine,dh31:0,sp:0,satiety:0,load:0}
 for(let i=0;i<250;i++)b.update(blank,h)
 rows.push({tyramine,DM1:b.pn,AKHR:b.akhr,TyrR:b.tyrR,hunger:b.hunger,P1:b.P1,pIP10:b.pip,food:b.food,wing:b.songMotor})
}
save('tyramine',rows);console.table(rows)
for(const r of rows)assert.equal(r.DM1,rows[0].DM1)
assert(rows.at(-1).P1>rows[0].P1 && rows.at(-1).TyrR<rows[0].TyrR)
