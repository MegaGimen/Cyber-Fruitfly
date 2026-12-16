import {Brain} from './brain.mjs'
import {World} from './life.mjs'
import assert from 'node:assert/strict'
const hungry={insulin:.12,akh:.84,tyramine:.12,dh31:0,sp:0,satiety:0,load:0}
const fed={...hungry,insulin:.96,akh:.03,tyramine:.98}
const blank={left:0,right:0,social:0,sweet:0,pixels:[],expansion:0,pressure:0,touch:0,
 sound:0,texture:0,dust:0,wallL:0,wallR:0,front:0,noise:0,diffuse:0,foot:1}
const vars=['snpfr','pn','olf','akhr','tyrR','food','hunger','mn','halt','advance','turnL','turnR','P1','pip','vpo','sag','oviIN','ovi','grooming','flight','power']
function assay(name,s,h,cut={},sex='M'){
 const b=new Brain(sex)
 const stimulus={...blank,...s}
 let u
 for(let i=0;i<250;i++)u=b.update(stimulus,h,cut)
 // Signed differential of the six leg-pool effectors, never an
 // instruction to the body. Preserve side, balance and lesion tests.
 const stride=b.legs.stride
 const strideBias=(stride[1]-stride[0]+stride[3]-stride[2]+stride[5]-stride[4])/3
 const record={name,sex,...Object.fromEntries(vars.map(k=>[k,b[k]])),strideBias,...u}
 assert.ok(Object.values(record).every(x=>typeof x==='string'||Number.isFinite(x)))
 console.log(JSON.stringify(record))
 return record
}
const left={left:.06,right:.046},right={left:left.right,right:left.left}
const a=assay('hungry-left',left,hungry),b=assay('fed-left',left,fed)
const ab=assay('hungry-right',right,hungry),zero=assay('equal',{left:.06,right:.06},hungry)
const blocked=assay('relay-cut',left,hungry,{olfA:true,olfB:true})
const receptor=assay('sNPFR-cut',left,hungry,{sNPF:true})
const insulin=assay('insulin-only',left,{...hungry,insulin:.96})
assay('fasted-no-odor',{},hungry)
assay('fed-no-odor',{},fed)
assay('no-DNa02',left,hungry,{DNa02:true})
assay('no-AKHR',left,hungry,{AKHR:true})
assay('sweet-hungry',{sweet:1},hungry)
assay('sweet-fed',{sweet:1},fed)
assay('sweet-no-halt',{sweet:1},hungry,{halt:true})
const femaleSignal={pixels:[89,90,91,92,93,94],social:.51,touch:.8}
assay('social-fasted',femaleSignal,hungry)
assay('social-fed',femaleSignal,fed)
assay('social-Dh31',femaleSignal,{...fed,dh31:1})
assay('social-no-Dh31R',femaleSignal,{...fed,dh31:1},{Dh31R:true})
for(const [label,sp,cut] of [['virgin',0,{}],['mated',1,{}],['no-SPR',1,{SPR:true}],['no-oviDN',1,{oviDN:true}],['no-oviIN',0,{oviIN:true}],['no-hearing',0,{hearing:true}]]){
 assay(label,{texture:1,sound:.42},{...fed,load:1,sp},cut,'F')
}
assert(a.strideBias>0&&ab.strideBias<0&&Math.abs(zero.strideBias)<1e-8)
assert(a.strideBias>b.strideBias&&a.pn>insulin.pn&&a.pn>receptor.pn)
assert(blocked.pn>0&&Math.abs(blocked.strideBias)<1e-8)
const w=new World(78),z=new World(78)
z.observe=()=>{} // no action may be selected by a label or scoring system
for(let i=0;i<1500;i++){
 w.step();z.step()
 for(let j=0;j<z.flies.length;j++){
   const f=w.flies[j],g=z.flies[j];g.mode='dead';g.time=300
   assert.deepEqual(f.command,g.command)
   assert.deepEqual([f.x,f.y,f.z,f.e,f.pair,f.fertile],[g.x,g.y,g.z,g.e,g.pair,g.fertile])
 }
}
assert.deepEqual(w.brood,z.brood)
const body=new World(),body2=new World()
body2.flies[0].e=.96
for(const world of [body,body2]){
 const fly=world.flies[0]
 fly.command={...fly.command,t1L:8,t1R:13,t2L:12,t2R:14,t3L:6,t3R:12,
  spike0:(1<<24)-1,pump:.5,wing:.2}
 for(let i=0;i<100;i++)world.move(fly)
}
assert(body.flies[0].dist>0&&body.flies[0].body.stroke>.5)
for(const k of ['x','y','yaw','speed','z','muscle'])assert.deepEqual(body.flies[0][k],body2.flies[0][k])
assay('unbalanced-equal',{left:.06,right:.06},hungry,{noBalance:true})
assay('unbalanced-left',left,hungry,{noBalance:true})
assay('unbalanced-right',right,hungry,{noBalance:true})
const none=assay('odorless',{},hungry)
assert(Math.abs(none.strideBias)<1e-8)
const clean=assay('bristles',{dust:1},fed)
const noGroom=assay('bristles-cut',{dust:1},fed,{groom:true})
assert(clean.groom>noGroom.groom)
