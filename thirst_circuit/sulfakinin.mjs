// Guo et al. 2021, Figures 5, 7 and 8, S7 raw data. A *hypothesis* for
// nutrient-dependent peptide transmission, distinct from fast synapses.
// The preparation provides two nutritional endpoints, no absolute molarity
// or secretion time constant. The 30 and 90 min exposures bracket slow
// kinetics. Only identified neurons and receptor classes are considered.
import d from './sulfakinin.json' with {type:'json'}
import thorax from '../motor/projections.json' with {type:'json'}
import display from './display.json' with {type:'json'}
const {tanh,atanh,expm1,max,min}=Math
const clamp=x=>min(1,max(0,x))
const [a,b]=d.arcLightSD
export const excess=(b-a)/b
const metabolic=atanh(excess)
const [touch, touchSource]=d.shared.leg
const [leg, displaySource]=d.shared.display
export const peptideTouch=touch
export const peptideDisplay=leg
export const peptideCells=d.sites.map(x=>x[0])
if (thorax.groups.touchIN[touch]!==peptideCells[touchSource] ||
    display.groups.convergence[leg]!==peptideCells[displaySource] ||
    d.sites.slice(0,2).some(x=>!x[2].includes('DSKMP1B')))
  throw Error('Wrong DSKMP1B owner')
const F=d.sites.map(x=>x[4])
const receptor=(name,key)=>d.positivePerSide[key]/d.receptors[name].length
export const prolegFraction=[receptor('front0','front'),receptor('front1','front')]
export const lipFraction=[receptor('lipL','lip'),receptor('lipR','lip')]
const ratio=d.lightOverStarved
export function validateSulfakinin(g) {
  for(const [group,rows] of Object.entries(d.receptors))
    for(const [j,id] of rows) {
      const n=g.nodes[j]
      if(n.bodyId!==id || (group.startsWith('front')?
        !['LgAG2','LgLG4'].includes(n.type)||group!=='front'+n.leg :
        !['LB3b','LB3c'].includes(n.type)||group!=='lip'+n.side))throw Error('DSK receptor slot changed')
    }
  if(g.nodes.some(x=>peptideCells.includes(x.idx)))throw Error('Duplicate DSK activity')
}
const inputs=Object.entries(d.edges).map(([label,links])=>{
  const [bank,key]=label.split('.')
  const n=links.length
  const slot=new Int32Array(n), dest=new Uint8Array(n), weights=new Float64Array(n)
  let length=0
  for(let j=0;j<n;j++) {
    const [k,i,nc,,,sign]=links[j]
    slot[j]=k
    dest[j]=i
    weights[j]=nc*sign
    length=max(length,k+1)
  }
  return {bank,key,label,n,slot,dest,weights,length,links}
})
function read(a,t,p,bank,key) {
  switch(bank) {
    case 'peptide':return p.v
    case 'central':return t.circuit.v
    case 'launch':return t.launch?.rate
    case 'court':return t.court?.[key]
    case 'display':return t.court?.display?.[key]
    case 'frontal':return t.court?.front?.local
    case 'interneurons':return t.court?.convergence.membrane
    case 'legs':return a.brain.legs[key]
    case 'engagement':return a.reproductive.engagement?.[key]
    case 'song':return a.reproductive.song?.[key]
    default:throw Error('Unknown DSK afferent '+bank)
  }
}
// This records excess over a fasted reference, not oscillations in mV.
export function newSulfakinin(glycemia=0) {
  const vec=()=>new Float64Array(F.length)
  const x=clamp(glycemia)
  const v=vec()
  v[0]=v[1]=tanh(metabolic*x)
  return {v,charge:vec(),open:vec(),target:vec(),pool:v[0]/excess,steps:0,cycles:0}
}
export function bindSulfakinin(a) {
  const t=a.thirstCandidate
  if(!t.sulfakinin) {
    t.sulfakinin=newSulfakinin(a.endocrine?.glucose??0)
    a.h.dsk=t.sulfakinin.pool
  }
}
// Estimate the long-term change in releasable peptide. The choice of the
// existing glucose variable as the nutritional correlate is an assumption,
// not a claim of direct glucosensing. Only MP1B secretes into this modeled
// SEZ channel. The MP3 neurons can affect it via their registered contacts.
export function stepSulfakinin(a,cut={},dt=0.01) {
  const t=a.thirstCandidate, p=t.sulfakinin
  p.bypass=Boolean(cut.legacyDsk)
  if(p.bypass)return
  const ids=cut.bodyIds ? (cut.bodyIds instanceof Set?cut.bodyIds:new Set(cut.bodyIds)):null
  const q=p.charge.fill(0), open=p.open.fill(0)
  for(const e of inputs) {
    if(cut.dskInputs||cut.dskFrom===e.label)continue
    const v=read(a,t,p,e.bank,e.key)
    if(!v){
      const sexSpecific = ['court','display','frontal','interneurons','engagement','song'].includes(e.bank)
      if((!t.court && sexSpecific)||cut.dskInputs)continue
      throw Error('Missing DSK input '+e.label)
    }
    if(v.length<e.length)throw Error('Truncated DSK input '+e.label)
    for(let j=0;j<e.n;j++) {
      const u=v[e.slot[j]]
      if(!u||ids?.has(e.links[j][3]))continue
      const k=e.dest[j], f=e.weights[j]*u
      q[k]+=f
      open[k]+=Math.abs(f)
    }
  }
  const nutrient=cut.dskMetabolic?0:clamp(a.endocrine?.glucose??0)
  // The resting MP1 increment is expressed relative to the refed ArcLight
  // amplitude. It is absent on MP3, where this recording was not made.
  const alpha=-expm1(-dt/.035)
  for(let k=0;k<F.length;k++) {
    const site=d.sites[k]
    const absent=cut[site[3]]||ids?.has(site[1])||cut.DskCells
    const drive=(F[k]*(k<2?metabolic*nutrient:0)+q[k])/(F[k]+open[k])
    p.target[k]=absent?0:max(0,tanh(drive))
    p.v[k]=absent?0:p.v[k]+alpha*(p.target[k]-p.v[k])
  }
  const activity=clamp((p.v[0]+p.v[1])/(2*excess))
  p.pool+=-expm1(-dt/(cut.longDskExposure?5400:1800))*((cut.noDskRelease?0:activity)-p.pool)
  a.h.dsk=p.pool
  p.steps++
  const channel=t.court?.display?.convergence
  if(channel)channel[leg]=cut.convergence?0:p.v[displaySource]
}
export function settleSulfakinin(a,delta) {
  const l=a.brain.legs,p=a.thirstCandidate.sulfakinin
  if(!p||p.bypass)return
  const u=p.v[touchSource]
  delta[touch]+=u-l.touchIN[touch]
  l.touchIN[touch]=u
  p.cycles++
}
export function receptorTransmission(exposure,fraction) {
  return 1-(1-ratio)*clamp(exposure)*fraction
}
export function prolegTransmission(side, exposure, cut) {
  if(exposure==null || side>=2 || cut.dskReceptors || cut.noDskProleg)return 1
  return receptorTransmission(exposure,prolegFraction[side])
}
export function lipTransmission(side, exposure, cut) {
  if(exposure==null || cut.dskReceptors || cut.noDskLip)return 1
  return receptorTransmission(exposure,lipFraction[side])
}
export function peptideDots(a,emit) {
  const p=a.thirstCandidate.sulfakinin
  if(p.bypass)return
  for(let j=0;j<p.v.length;j++) if(p.v[j]>.02)emit(peptideCells[j],p.v[j],false,false)
}
