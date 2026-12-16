import {World,dt} from './life.mjs'
import assert from 'node:assert/strict'
const results=[]
function run(name,t,world,cut={},event=()=>{}){
 const w=world(),a=w.flies[0]; w.cut=cut
 let air=0,turn=0,seen=0,facing=0,gap=0,maxZ=0,energ=a.e,enc=0
 for(let k=0;k<t/dt;k++){
  event(w,k)
  w.step()
  assert.ok(w.flies.every(f=>[f.x,f.y,f.yaw,f.z,f.e].every(Number.isFinite)))
  maxZ=Math.max(maxZ,a.z)
  if(a.mode==='airtrack')air+=dt
  if(w.lure&&w.t>.4){
   const dx=w.lure.x-a.x,dy=w.lure.y-a.y,d=Math.hypot(dx,dy)
   const dot=(dx*Math.cos(a.yaw)+dy*Math.sin(a.yaw))/d
   seen++;gap+=d;facing+=+(dot>Math.cos(Math.PI/6))
  }
 }
 const result={name,t,...w.count,intake:+a.foodIntake.toFixed(3),deltaEnergy:+(a.e-energ).toFixed(3),maxZ:+maxZ.toFixed(2),air:+air.toFixed(2),gap:seen?+(gap/seen).toFixed(2):null,facing:seen?+(facing/seen).toFixed(3):null}
 results.push(result)
 console.log(JSON.stringify(result));return result
}
function food(seed){const w=new World(seed,'empty');const a=w.flies[0];a.e=.29;a.yaw=.25*(seed%7-3);w.addFood(seed%4,(seed%5-2)*6);return w}
for(let i=1;i<=12;i++) for(const k of ['base','smell','MN9'])run('food-'+k+'-'+i,6,()=>food(i),{[k]:true})
for(const side of [1,-1])for(const k of ['base','blind','track'])run('lure-'+k+'-'+side,2.2,()=>new World(71,'empty'),{[k]:true},w=>{w.lure={x:6+16*w.t,y:side*10*Math.sin(w.t*3+.4)}})
for(const k of ['base','escape'])run('loom-'+k,1.2,()=>new World(13,'empty'),{[k]:true},(w,i)=>{if(i===15)w.loom(w.flies[0].x+1,w.flies[0].y)})
for(const k of ['base','song','pheromone','reject'])run('social-'+k,28,()=>new World(),{[k]:true})
for(let i=0;i<10;i++)run('arena-'+i,36,()=>{
 const w=new World(150+i)
 for(const a of w.flies){a.x+=12*(w.rand()-.5);a.y+=26*(w.rand()-.5);a.yaw=w.rand()*6.28}
 for(const f of w.food){f.x+=10*(w.rand()-.5);f.y+=20*(w.rand()-.5)}
 return w
})
run('starve',90,()=>{const w=new World(1,'empty');w.flies[0].e=.28;return w})
function success(group,prop){
 const matches=results.filter(a=>a.name.startsWith(group))
 return matches.filter(a=>a[prop]>0).length
}
function pick(name){return results.find(a=>a.name===name)}
assert.equal(success('food-base','intake'),12)
assert.equal(success('food-MN9','intake'),0)
assert.ok(success('food-smell','intake')<success('food-base','intake'))
assert.equal(pick('loom-base').escapes,1)
assert.equal(pick('loom-escape').escapes,0)
assert.ok(pick('social-base').births>0)
for(const k of ['song','pheromone','reject'])assert.equal(pick('social-'+k).mates,0)
for(const s of [1,-1]){
 const a=pick('lure-base-'+s)
 assert.ok(a.facing>pick('lure-track-'+s).facing&&a.air>0&&a.maxZ>1)
}
assert.equal(success('starve','deaths'),1)
assert.ok(success('arena','births')>0)
