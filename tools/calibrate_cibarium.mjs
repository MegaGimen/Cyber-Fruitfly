// Calibration preparation only. The search is over one mechanical conductance,
// with constant extension from an independently recorded pipette response.
import { readFileSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import {Feeding,gut} from '../endocrine/feeding.mjs'
import {mealNL,pumpVolume} from '../endocrine/hydration.mjs'
import {OralFeedback} from '../motor/oral.mjs'
import {Aqueous} from '../visceral/path.mjs'
const read=(rel)=>readFileSync(new URL(rel,import.meta.url))
const hash=(rel)=>createHash('sha256').update(read(rel)).digest('hex')
const record='../results/audit/phase15al_standard.json'
const reference='../audit/cibarium_reference.json'
const benchmarks=JSON.parse(read(reference)), lab=JSON.parse(read(record))
assert.ok(lab.complete&&!lab.gitDirty)
const water=lab.rows.find(x=>x.spec==='F-4-intact-water')
assert.equal(water.hash,lab.rows.find(x=>x.spec==='F-4-restore-water').hash)
const {extension,aperture,temperature}=water.standardInput
const dt=.0005
const {max,min}=Math
const relax=(v,x,t)=>v+(x-v)*-Math.expm1(-dt/t)
const average=(a)=>a.reduce((s,x)=>s+x,0)/a.length
const baseIn=1.25/.077,baseOut=2.1/.077
function evaluate(scale) {
  const b=new Feeding(),q=gut(),o=new OralFeedback()
  b.aqueous=new Aqueous(q)
  const s={bolus:0,lipTouch:[1,1],oral:o},cut={}
  let vol=0,closed=false,onset=0,exit=0,last=0,stroke=0,trough=1
  const cycles=[]
  for(let j=0;j<8000;j++){
    s.bolus=vol
    q.pureNL=vol*pumpVolume*mealNL
    if(j%20===0)o.input(s,cut)
    b.advance(s,extension,cut,relax)
    const compress=b.swallow>.4||(closed&&b.swallow>=.2)
    if(compress&&!closed){
      if(onset>=2000)cycles.push({
        period:(j-onset)*.5,closure:(exit-onset)*.5,draining:(last-onset)*.5,
        fill:(j-exit)*.5,stroke,trough})
      onset=j
      stroke=0
      trough=vol
    }
    if(!compress&&closed)exit=j
    if(!compress)vol=min(1,vol+dt*baseIn*scale*aperture*max(0,b.fill-.035)*max(0,b.valve-.035))
    else{
      const amount=min(vol,dt*baseOut*scale*max(0,b.swallow-.025)*(.17+.83*b.entry))
      if(amount>0)last=j+1
      vol-=amount
      stroke+=amount
      trough=min(trough,vol)
    }
    closed=compress
  }
  assert.ok(cycles.length>3)
  const mean=(key)=>average(cycles.map(x=>x[key]))
  return {scale,hz:1000/mean('period'),stroke:mean('stroke'),trough:mean('trough'),
    fillMS:mean('fill'),closureMS:mean('closure'),drainingMS:mean('draining'),cycles:cycles.length}
}
const prior=evaluate(1)
function fit(freq,stroke){
  let low=prior,high=prior
  assert.ok(low.hz<freq)
  while(high.hz<freq) {
    low=high
    high=evaluate(low.scale*2)
    assert.ok(high.scale<128,'Could not bracket the measured period')
  }
  for(let j=0;j<21;j++){
    const step=evaluate((low.scale+high.scale)/2)
    if(step.hz<freq)low=step
    else high=step
  }
  const x=Math.abs(low.hz-freq)<Math.abs(high.hz-freq)?low:high
  return {...x,effectiveNL:stroke/x.stroke,predictedRate:x.hz*stroke}
}
const {frequencyHz:hz,strokeNL:vol}=benchmarks.main
const fitted=fit(hz.estimate,vol.estimate)
const result={reference:hash(reference),record:hash(record),temperature,extension,aperture,
  prior, fitted,
  bounds:[-1,1].flatMap(i=>[-1,1].map(j=>fit(hz.estimate+i*hz.readingRange,vol.estimate+j*vol.readingRange)))}
const text=JSON.stringify(result,(k,v)=>typeof v==='number'?+v.toPrecision(12):v,2)+'\n'
const dest='../thirst_circuit/cibarium.json'
if(process.argv.includes('--check'))assert.equal(read(dest).toString(),text)
else writeFileSync(new URL(dest,import.meta.url),text)
console.log({prior,fitted})
