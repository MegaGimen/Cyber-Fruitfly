// Retinal projection for all LPLC4 cells in the same specimen. The
// observer sees light per column. The old geometric expansion proxy is
// retained only in the explicitly requested control arm.
import {decode} from '../radial/motion.mjs'
import data from './lplc4_fields.json' with {type:'json'}
import prior from './frontal_fields.json' with {type:'json'}
import connections from './plp_pair.json' with {type:'json'}
import thorax from '../motor/projections.json' with {type:'json'}
import motor from './engagement.json' with {type:'json'}
import {integrateRelease,filterReleases,makeBank} from './release_bank.mjs'
import {newLaminaState,readLamina} from './frontal_vision.mjs'
const {optic,recurrent}=connections
const n=optic.length
const hz=motor.reference.referenceHz
const eyes=data.eyes
for(let h=0;h<2;h++) {
  if(data.sha256!==prior.sha256 ||
     JSON.stringify(eyes[h].sources)!==JSON.stringify(prior.eyes[h].sources))
    throw Error('The two visual populations must read exactly the same columns')
}
const channels=eyes.flatMap(e=>e.targets)
const measured=Float64Array.from(optic,([id,body,count,slot],i)=>{
  const x=channels[i]
  if(x[0]!==id || x[1]!==body || x[2]!=='LPLC4' ||
     thorax.groups.loom[slot]!==id || thorax.cells[id][0]!==body || count<1)
    throw Error('LPLC4 input or output order')
  return count
})
const targets=Uint16Array.from(optic,row=>row[3])
const filters=new Map()
function operator(mask){
  const packed=eyes.map(eye=>{
    const array=decode(eye.weights)
    const raw=new Float32Array(array.buffer,array.byteOffset,array.byteLength/4)
    const k=eye.sources.length*eye.targets.length
    if(raw.length!==k*4)throw Error('LPLC4 transfer dimensions')
    const result=new Float64Array(k)
    for(let j=0;j<k;j++)for(let channel=0;channel<4;channel++)
      if(!(channel&mask))result[j]+=raw[4*j+channel]
    return result
  })
  filters.set(mask,packed)
  return packed
}
export function lplcState(share){
  return {
    receptor:share?null:newLaminaState(),
    input:new Float64Array(n), current:new Float64Array(n), rate:new Float64Array(n),
    spikes:makeBank(n),steps:0,
  }
}
export function columnProjection(q,source,cut={},ids=null){
  const mask=(cut.Dm3?1:0)|(cut.TmY21?2:0)
  const fields=filters.get(mask)??operator(mask)
  let cell=0
  for(let h=0;h<2;h++) {
    const weights=fields[h], v=source.axons[h]
    let pos=0
    for(let j=0;j<eyes[h].targets.length;j++,cell++){
      let current=0
      for(let k=0;k<v.length;k++)current+=v[k]*weights[pos++]
      q.input[cell]=cut.lplc4Lamina?0:current*measured[cell]
    }
  }
  q.current.set(q.input)
  if(!cut.lplc4Recurrent) for(let j=0;j<recurrent.length;j++){
    const r=recurrent[j]
    q.current[r[1]]+=r[2]*q.rate[r[0]]
  }
  for(let i=0;i<n;i++){
    const off=cut.blind||cut.motionNull||cut.LPLC4||ids?.has(optic[i][1])
    integrateRelease(q.spikes,i,q.current[i],hz,off)
    q.rate[i]=off?0:filterReleases(q.spikes,i,q.rate[i],.035,hz)
  }
  q.steps++
}
export function advanceLPLC4(a,cut,ids) {
  const t=a.thirstCandidate,q=t.lplc4
  const source=t.court?.front??q.receptor
  if(q.receptor){
    const ref=t.objectMotion
    readLamina(q.receptor,a.optics.camera.pixels,ref.background,ref.initialised,cut,ids)
  }
  columnProjection(q,source,cut,ids)
}
export function writeLPLC4(q,out,cut){
  if(cut.legacyLPLC4)return
  for(let i=0;i<n;i++)out[targets[i]]=cut.blind||cut.LPLC4?0:q.rate[i]
}
export function lplcDots(a,emit){
  const q=a.thirstCandidate.lplc4
  for(let j=0;j<n;j++)if(q.rate[j]>.02)emit(optic[j][0],q.rate[j],true,false)
}
