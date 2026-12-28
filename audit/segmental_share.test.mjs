import test from 'node:test'
import assert from 'node:assert/strict'
import { allocatedRate } from '../thirst_circuit/segmental.mjs'
test('inhibited cleaning axis receives exactly zero with a residual firing rate', () => {
  for (const [rate,den,axis] of [
    [4.2202642192091755,6e-323,-20.984818973508247],
    [4.9482086268132335,2.5e-323,-6.185686035260878],
  ]) {
    assert.ok(Number.isNaN((rate/den)*Math.max(0,axis)))
    assert.equal(allocatedRate(rate,axis,den),0)
    assert.equal(allocatedRate(rate,den,den),rate)
    assert.equal(allocatedRate(rate,0,0),0)
  }
})
test('subnormal positive drives share the rate, without flooring away a tiny signal',()=>{
  for (let k=1;k<40;k++) {
    const a=Number.MIN_VALUE*k
    const b=Number.MIN_VALUE*(40-k)
    const x=allocatedRate(42,a,a+b)
    const y=allocatedRate(42,b,a+b)
    assert.ok(Number.isFinite(x)&&x>0&&x<=42&&Math.abs(x+y-42)<1e-13)
  }
})
test('ordinary recruitment retains the exact operation order',()=>{
  for (const r of [0,1e-110,.4,10,60]) for(const w of [1e-270,1e-30,.3,3,120]) {
    const d=w*1.7
    assert.equal(allocatedRate(r,w,d),(r/d)*w)
  }
})
