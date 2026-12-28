// Optical preparation. The stimuli are luminance vectors in the same
// column order as the camera, never an input score or a contact label.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync,writeFileSync,existsSync,renameSync } from 'node:fs'
import { anatomy } from '../radial/motion.mjs'
import { lplcState,advanceLPLC4 } from '../thirst_circuit/lplc4.mjs'
import { freshVisual,sampleMotion } from '../thirst_circuit/retinal_motion.mjs'
import pair from '../thirst_circuit/plp_pair.json' with {type:'json'}
const out=process.argv[2]
assert.ok(out&&!existsSync(out))
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const hash=()=>createHash('sha256')
const d={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),complete:false,
  scope:'One column vector every 10 ms. Frames 25..89 show the stimulus. Radial growth at 40 ms l/v. Signal during expansion is separated from offset. Rectification and leakage are cell-model hypotheses.',
  harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  trials:{},checks:{},fields:['timeMS','peakCurrent','peakRate','spikes','left','right']}
assert.ok(!d.gitDirty)
const {max,min,abs,hypot,atan2,asin,PI}=Math
const xy=Array.from(anatomy.left,(_,j)=>[atan2(anatomy.rays[3*j+1],anatomy.rays[3*j])*180/PI,asin(anatomy.rays[3*j+2])*180/PI])
const hemis=pair.optic.map(([,id])=>id)
const sides=JSON.parse(readFileSync(new URL('./lplc4_registry.json',import.meta.url)))
assert.ok(hemis.every((id,i)=>sides[i].id===id))
function run(name,condition,cut={},ids=null){
 const q=lplcState(false),r=freshVisual(),pixels=new Float64Array(xy.length)
 const a={thirstCandidate:{lplc4:q,objectMotion:r},optics:{camera:{pixels}}}
 const result=d.trials[name]={condition,cut,blocked:ids?[...ids]:[],peak:0,negative:0,peakRate:0,first:null,prior:0,during:0,offset:0,samples:[]}
 const image=hash(),voltage=hash()
 for(let t=0;t<120;t++){
  const z=t-25
  for(let j=0;j<pixels.length;j++){
    const [x,y]=xy[j]
    const on=t>=25&&t<90&&(
      condition==='dark'||condition==='white'||
      condition==='loom'&&hypot(x,y)<atan2(4,64-z)*180/PI||
      condition==='lateral'&&hypot(x-60,y)<atan2(4,64-z)*180/PI||
      condition==='bar'&&hypot(x-100+3*z,y)<8||
      condition==='darkBar'&&abs(x-100+3*z)<12)
    pixels[j]=condition==='white'?(on?.98:.03):(on?.02:.75)
  }
  image.update(pixels)
  advanceLPLC4(a,cut,ids)
  sampleMotion(r,pixels,cut)
  voltage.update(q.input).update(q.spikes.vm).update(q.rate).update(q.spikes.count)
  const high=max(...q.input),rate=max(...q.rate)
  result.peak=max(result.peak,high)
  result.negative=min(result.negative,...q.input)
  result.peakRate=max(result.peakRate,rate)
  let n=0,left=0,right=0
  for(let j=0;j<q.rate.length;j++){
    n+=q.spikes.count[j]
    if(sides[j].eye==='L')left+=q.rate[j]
    else right+=q.rate[j]
  }
  if(n)result.first??=(t+1)*10
  result[t<25?'prior':t<90?'during':'offset']+=n
  if(n||t%10===0)result.samples.push([(t+1)*10,high,rate,n,left,right])
 }
 result.images=image.digest('hex')
 result.voltage=voltage.digest('hex')
 result.population=[...q.spikes.total]
 console.log(name,result.during,result.offset,result.peak.toFixed(4))
}
for(const name of ['uniform','dark','white','loom','lateral','bar','darkBar'])run(name,name)
run('blind','white',{blind:true})
run('lamina','white',{L1:true,L2:true,L3:true})
run('cells','white',{LPLC4:true})
run('ids','white',{},new Set(hemis))
run('noFeedback','white',{lplc4Recurrent:true})
run('rawLoom','loom',{rawLuminance:true})
run('rawLateral','lateral',{rawLuminance:true})
run('rawWhite','white',{rawLuminance:true})
run('restore','white')
const x=d.trials
d.checks={
  noPrior:Object.values(x).every(t=>t.prior===0),
  blank:x.uniform.peak===0 && !x.uniform.first, input:x.white.during>0 && x.dark.during>0,
  independent:['blind','lamina','cells','ids','noFeedback','restore'].every(k=>x[k].images===x.white.images),
  cuts:['blind','lamina','cells','ids'].every(k=>!x[k].first&&x[k].peakRate===0),
  restore:x.restore.voltage===x.white.voltage,
  matched:x.rawLoom.images===x.loom.images&&x.rawLateral.images===x.lateral.images&&x.rawWhite.images===x.white.images,
  twoUnits:Math.abs(x.white.peak-2*x.rawWhite.peak)<1e-10&&Math.abs(x.loom.negative-2*x.rawLoom.negative)<1e-10,
  stable:clean()&&git('rev-parse','HEAD')===d.gitHead}
d.integrity=Object.values(d.checks).every(Boolean)
d.responses={approach:x.loom.during>0,lateral:x.lateral.during>0,moving:x.bar.during>0||x.darkBar.during>0}
d.complete=true
writeFileSync(out+'.tmp',JSON.stringify(d,null,2)+'\n')
renameSync(out+'.tmp',out)
if(!d.integrity||!d.responses.approach)process.exitCode=1
