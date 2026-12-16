import assert from 'node:assert/strict'
import {create} from './scenes.mjs'
import {Timeline} from './history.mjs'
const t=new Timeline(create(5,495),4),a=[]
for(let i=0;i<380;i++){
 a.push(structuredClone(t.sample(0,true)))
 t.advance()
}
const seed=t.w.seed
for(let i=379;i>=0;i--){t.seek(i);assert.deepEqual(t.sample(0,true).flies,a[i].flies);assert.deepEqual(t.sample(0,true).neural,a[i].neural)}
for(let i=0;i<380;i++){assert.deepEqual(t.sample(0,true).food,a[i].food);t.advance()}
assert.equal(t.w.seed,seed)
assert(t.sample(1,true).flies[1].h.sp>0)
t.advance()
assert.equal(t.tick,381)
for(let i=0;i<20;i++)t.advance()
t.seek(0);assert.equal(t.tick,1)
const d=new Timeline(create(0,12))
d.advance();d.point({x:9,y:4});d.seek(0);d.point({x:0,y:0})
assert.equal(d.sample(0,false).point.x,18);d.advance();assert.equal(d.sample(0,false).point.x,9)
console.log('Frame matching, RNG, social SP, history boundary and stimulus passed')

// Export must describe the exact historical frame, including spike bins.
const x=new Timeline(create(6,495))
for(let i=0;i<61;i++)x.advance()
const current=x.detail(0)
assert.equal(current.responses.length,803)
assert.equal(current.spikes.length,24)
assert(current.responses.every(([id,type,v])=>id&&type&&Number.isFinite(v)))
assert(current.spikes.every(([,type,row])=>/^(DLM|DVM)/.test(type)&&row.every(ms=>ms>=0&&ms<=9)))
for(let i=0;i<64;i++)x.advance()
x.seek(61);assert.deepEqual(x.detail(0),current)
const moving=new Timeline(create(11,543))
for(let i=0;i<90;i++)moving.advance()
const at90=moving.sample(0,true)
assert.notEqual(at90.point.x,18)
moving.point({x:12,y:7});moving.advance()
assert.deepEqual(moving.sample(0,true).point,{x:12,y:7})
