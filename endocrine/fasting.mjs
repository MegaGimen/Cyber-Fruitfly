// Paired, deterministic assays. The controller and its parameters are unchanged.
import {create} from '../observe/scenes.mjs'
import {Brain,dt} from './brain.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=new URL('../results/fasting/',import.meta.url)
fs.mkdirSync(dir,{recursive:true})
const save=(name,rows)=>{
 const keys=Object.keys(rows[0])
 fs.writeFileSync(new URL(name+'.csv',dir),[keys.join(','),...rows.map(row=>keys.map(k=>typeof row[k]==='number'?+row[k].toFixed(7):row[k]).join(','))].join('\n')+'\n')
}
assert.equal(dt,.01)
const ids=[495,42,137,71,19,606,303,911,10,202],history=[],summary=[]
for(const seed of ids){
 const w=create(1,seed),a=w.flies[0]
 let crossing=null,spent=0,at5=0
 for(let i=1;i<=7500;i++){
  if(i===501)w.food=[]
  // Reintroduce the patch at a fixed distance in front. No injection into brain or gut.
  if(i===6501)w.addFood(a.x+10*Math.cos(a.yaw),a.y+10*Math.sin(a.yaw))
  const zBefore=a.z
  w.step()
  const {h,brain:b}=a
  spent+=dt*(.0045+.00019*a.speed+.021*Math.min(1,zBefore))
  assert(Math.abs(a.e-(.58+a.foodIntake-spent))<1e-9)
  if(i===500)at5=a.foodIntake
  if(i>500&&i<=6500){
   assert.equal(at5,a.foodIntake)
   if(crossing===null&&b.hunger>=.5)crossing=i*dt
  }
  if(i%10===0)history.push({seed,t:i*dt,energy:a.e,ingested:a.foodIntake,gut:a.gut,protein:a.protein,insulin:h.insulin,AKH:h.akh,tyramine:h.tyramine,Dh31:h.dh31,sNPFR:b.snpfr,AKHR:b.akhr,TyrR:b.tyrR,hunger:b.hunger,DM1:b.pn,MN9:b.mn,speed:a.speed,height:a.z})
 }
 summary.push({seed,at5,crossing,refed:a.foodIntake-at5,finalHunger:a.brain.hunger})
}
save('history',history);save('seeds',summary);console.table(summary)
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
