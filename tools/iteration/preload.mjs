// Offline acceleration only. Every selected source must match its reviewed
// version. No change to frame cadence, sensory arrays or model parameters.
import '../retina/preload.mjs'
import {createRequire,registerHooks} from 'node:module'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync,renameSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const pins={
  'radial/motion.mjs':'3094e9585f9bf7d3c675568465104089cb32376ac72399bc65875d79adbfcf27',
  'thirst_circuit/lplc4.mjs':'f23e821144dc4c9e323e2cdbabfe5a7679b99544550cb94f66f38c4f8e9b34a0',
  'thirst_circuit/frontal_vision.mjs':'1e6aa3d80d9ef511753f8d444f72d1d92f0d2603b953c5476a0eb2d749b4b8db',
  'thirst_circuit/court_projection.mjs':[
    'a6761e9ff02ce937d9a0f6e25620d0d1679236f58bcd7f1a7db6931c7eaf1c4b',
    '76065c5786253b5afc06e644fd5250df1452482858a6e61a1a3e960723c41e36',
    '77c26af2b22bd7432dd64e66bf3a86b9dfe2705807abe1f8b51880ce1ecae9fc',
  ],
  'thirst_circuit/release_bank.mjs':'8fa21107b612c4f5c56d5e51e1e70f9aa6e6108b037425ba4f96a61e0bb7c294',
}
const src=fileURLToPath(new URL('step.cc',import.meta.url))
const cache=fileURLToPath(new URL('../../node_modules/.cache/cyber-fruitfly/',import.meta.url))
const flags=['-O3','-mavx512f','-ffp-contract=off','-fno-fast-math','-fPIC','-shared','-std=c++17']
const stamp=digest(Buffer.concat([readFileSync(src),Buffer.from(JSON.stringify(flags))]))
const dst=resolve(cache,'iteration-'+stamp+'.node')
if(!existsSync(dst)){
  mkdirSync(cache,{recursive:true})
  const tmp=dst+'.'+process.pid
  execFileSync('g++',[...flags,'-I',resolve(process.execPath,'../../include/node'),src,'-o',tmp])
  renameSync(tmp,dst)
}
const lib=createRequire(import.meta.url)(dst)
const test=process.env.CF_STEP_VERIFY==='1'
const counters={motion:0,project:0,release:0,checked:0}
const cacheRows=new WeakMap()
function same(x,y,label){
  if(x.length!==y.length)throw Error('Wrong size for '+label)
  for(let j=0;j<x.length;j++)if(!Object.is(x[j],y[j]))
    throw Error('Iteration mismatch '+label+' ['+j+'] '+x[j]+' vs '+y[j])
  counters.checked+=x.length
}
function project(weights,input){
  const cols=input.length
  let v=cacheRows.get(weights)
  if(!v){
    const n=weights.length/cols
    if(!Number.isInteger(n)||n<1||!cols)throw Error('Invalid eye shape')
    const data=new Float64Array(Math.ceil(n/8)*8*cols)
    for(let i=0;i<n;i++)for(let j=0;j<cols;j++)data[(i>>3)*8*cols+j*8+(i&7)]=weights[i*cols+j]
    v={n,cols,data,result:new Float64Array(n)}
    cacheRows.set(weights,v)
  }
  if(cols!==v.cols)throw Error('Retinal shape changed')
  lib.project(v.n,cols,v.data,input,v.result)
  counters.project++
  if(test){
    const expected=new Float64Array(v.n)
    for(let i=0,k=0;i<v.n;i++)for(let j=0;j<cols;j++)expected[i]+=input[j]*weights[k++]
    same(expected,v.result,'eye')
  }
  return v.result
}
const times=new Map()
const masks=new Map()
function release(bank,inputs,v,hz,group,cut,ids,type,integrate,filter){
  const n=v.length
  let constants=times.get(hz)
  if(!constants){
    constants=new Float64Array(304)
    constants[202]=Math.exp(-.01/.035)
    for(let i=0;i<=100;i++){
      constants[i]=Math.exp(-i/200)
      constants[101+i]=Math.exp(-i/50)
      constants[203+i]=Math.exp((-(100-i)*.0001)/.035)/(.035*hz)
    }
    times.set(hz,constants)
  }
  let disabled=masks.get(n)
  if(!disabled)masks.set(n,disabled=new Uint8Array(n))
  for(let i=0;i<n;i++){
    const c=group[i]
    disabled[i]=+(type===0?!!(cut.courtRelays||ids?.has(c[0])||cut[c[1]]):
       type===1?!!(cut.blind||cut.motionNull||cut.LPLC4||ids?.has(c[1])):
       !!(cut.frontalCells||cut[c[2]]||ids?.has(c[1])))
  }
  const shadow=test?structuredClone(bank):null
  const expected=test?v.slice():null
  lib.release(n,bank.vm,bank.current,bank.previous,bank.refractory,bank.count,bank.total,bank.time,
    inputs,v,disabled,hz,.275*.005,constants)
  counters.release++
  if(test){
    for(let i=0;i<n;i++){
      integrate(shadow,i,inputs[i],hz,disabled[i])
      expected[i]=disabled[i]?0:filter(shadow,i,expected[i],.035,hz)
    }
    for(const k in shadow)same(bank[k],shadow[k],'membrane '+k)
    same(v,expected,'filtered rates')
  }
}
const constants=new Float64Array(3)
function motion(p,q,r,source,mid,end,sign,drive,T,brake,a,b,alpha,cut){
  constants[0]=a; constants[1]=b; constants[2]=alpha
  const mask=(cut.T4?1:0)+(cut.T5?2:0)
  lib.motion(p.length,p,q,r,source,mid,end,sign,drive,T,brake,constants,1+mask)
  counters.motion++
}
const key='cyber.iteration.1'
globalThis[Symbol.for(key)]=Object.freeze({project,release,motion,counters,same})
const api='globalThis[Symbol.for("'+key+'")]'
const nativeCall=(args)=>api+'.release('+args+',integrateRelease,filterReleases)'
function span(s,left,right,fn){
  const i=s.indexOf(left)
  const j=s.indexOf(right,i+left.length)
  if(i<0||j<=i||s.indexOf(left,i+1)>=0)throw Error('Unexpected loop '+left.slice(0,35))
  return s.slice(0,i)+fn(s.slice(i,j))+'\n'+s.slice(j)
}
registerHooks({load(url,context,next){
  const path=Object.keys(pins).find(k=>url.endsWith('/'+k))
  if(!path)return next(url,context)
  if(![pins[path]].flat().includes(digest(readFileSync(new URL(url)))))throw Error('Unexpected numerical source '+path)
  const item=next(url,context)
  let s=Buffer.from(item.source).toString('utf8')
  if(path==='radial/motion.mjs'){
    s=span(s,'    for (let i = 0; i < nT; i++) {\n      const s = sign[i]','    for (let i = 0; i < nI; i++)',old=>{
      const call=api+'.motion(p,q,r,source,mid,end,sign,drive,T,brake,a,b,alpha,cut)'
      if(!test)return '    '+call
      return '    {const copies=[p,q,r,drive,T].map(v=>v.slice());'+api+
        '.motion(copies[0],copies[1],copies[2],source,mid,end,sign,copies[3],copies[4],brake,a,b,alpha,cut);\n'+
        old+'\n    ;[p,q,r,drive,T].forEach((v,i)=>'+api+'.same(copies[i],v,"motion"+i))}'
    })
  }
  if(path==='thirst_circuit/frontal_vision.mjs'){
    s=span(s,'    let pos = 0\n    for (const t of fields.eyes[h].targets)','      // Undo only',old=>
      old.replace('let pos = 0','let pos = 0\n    const batch = '+api+'.project(weights,src)').replace(
       /      let current = 0\n      for \(let k = 0; k < src.length; k\+\+\).*\n/,
       '      const current=batch[pos++]\n'))
    if(!s.includes('const current=batch[pos++]'))throw Error('Frontal dispatch failed')
    s=span(s,'  for (let j = 0; j < n; j++) {\n    const c = graph.newCells[j]','  if (!cut.frontalOutputs)',
      ()=>nativeCall('q.spikes,q.current,q.local,rate,graph.newCells,cut,ids,2'))
  }
  if(path==='thirst_circuit/lplc4.mjs'){
    s=span(s,'    let pos=0','  q.current.set(q.input)',()=>
      '    const currents='+api+'.project(weights,v)\n'+
      '    for(let j=0;j<currents.length;j++,cell++)q.input[cell]=cut.lplc4Lamina?0:currents[j]*measured[cell]\n  }')
    s=span(s,'  for(let i=0;i<n;i++){\n    const off=cut.blind','  q.steps++',
      ()=>nativeCall('q.spikes,q.current,q.rate,hz,optic,cut,ids,1'))
  }
  if(path==='thirst_circuit/court_projection.mjs'){
    const boundary=s.includes('recordRelayRelease')?'  if(!cut.gradedIntermediates)recordRelayRelease':'  for (const k of target) {'
    s=span(s,'  for (let i = 0; i < v.length; i++) {\n    const cell = catalog.middle[i]',boundary,
      old=>'  if(!cut.gradedIntermediates){'+nativeCall('d.spikes,u,v,motorData.reference.referenceHz,catalog.middle,cut,ids,0')+'}else '+old)
  }
  return {...item,source:s}
}})
console.error('Local iteration',stamp,test?'checked':'batched')
