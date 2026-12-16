// 90 seconds, using the production 60-second ring. Keep the two flies,
// including after reproduction, and test that seeking does not advance time.
import { create } from './scenes.mjs'
import { Timeline } from './history.mjs'
import assert from 'node:assert/strict'
const w = create(5, 80761)
const t = new Timeline(w)
let maxPartners = 0,furthestPair = 0
let saved
for(let i=1;i<=9000;i++){
  t.advance()
  if(i===3000)saved=structuredClone(t.detail(1))
  maxPartners=Math.max(maxPartners,w.flies.length)
  for(const a of w.flies){
    assert([a.x,a.y,a.z,a.e,a.yaw,a.digest.volume,a.digest.crop].every(Number.isFinite))
    assert(a.z>=0&&a.e>=0&&a.e<=1+1e-8)
    if(a.pair){
      const f=w.flies.find(x=>x.id===a.partner)
      assert(f&&f.pair&&f.partner===a.id)
      furthestPair=Math.max(furthestPair,Math.hypot(f.x-a.x,f.y-a.y,f.z-a.z))
    }
  }
}
assert(furthestPair<4.3)
assert(t.frames.length===6001&&t.first===3000)
const end=t.detail(0),seed=w.seed
t.seek(-1);assert.deepEqual(t.detail(1),saved)
t.seek(t.end);assert.deepEqual(t.detail(0),end);assert.equal(seed,w.seed)
console.log('90s stable; peak adults',maxPartners,'paired separation (mm)',furthestPair.toFixed(4))

// A previously coupled animal cannot receive SP through empty space.
const separated=create(3,701)
const [a,b]=separated.flies
a.pair=b.pair=1
a.partner=b.id;b.partner=a.id
a.command={...a.command,transfer:1}
separated.interact()
assert(!a.pair&&!b.pair&&b.h.sp===0&&b.fertile===0)
