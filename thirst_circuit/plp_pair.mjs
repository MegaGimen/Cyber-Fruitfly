// One current integration for each of the two PLP092 cells. One was
// already in the courtship projection, one in the takeoff relay table.
// The latter must still be available to its old postsynaptic partners.
import data from './plp_pair.json' with {type:'json'}
import network from './court_inputs.json' with {type:'json'}
import launch from './recruitment.json' with {type:'json'}
import motor from './engagement.json' with {type:'json'}
import frontal from './frontal_network.json' with {type:'json'}
import {makeBank,integrateRelease,filterReleases} from './release_bank.mjs'
export const [plpLaunch,plpMiddle]=data.owner
const [first,second]=data.sites
if(launch.local[plpLaunch]!==first[0] || network.groups.middle[plpMiddle]!==second[0])
  throw Error('PLP092 owner changed')
const rate=motor.reference.referenceHz
const index = Object.create(null)
let load=0
for(const [k,src] of Object.entries(data.projections)){
  const rows = []
  for(const [i,post,n,global,id,type,sign] of src){
    const cell=k==='frontalLocal'?frontal.newCells[i]:[network.groups[k][i],...network.cells[global]]
    if(cell[0]!==global || cell[1]!==id || cell[2]!==type || cell[4]!==sign || (post!==0&&k!=='middle'))
      throw Error('Invalid presynaptic PLP092 register '+k+' '+id)
    rows.push([i,post,sign*n])
    if(post===0)load+=n
  }
  index[k]=rows
}
const outgoing=data.output[0]
export const pairedOutputs=outgoing.map((n,i)=>[0,i,n])
for(let i=0;i<2;i++)if(data.endpoints[i]!==network.cells[network.groups.engage[i]][0])
  throw Error('DNa12 target order differs')
export function plpState(){
  return {spikes:makeBank(1),input:new Float64Array(2),rate:0,steps:0,enabled:false}
}
export function beginPair(d,cut) {
  const x=d.plp
  x.enabled=!cut.singlePLP
  x.input.fill(0)
}
export function plpInput(pair,k,v,scale=1) {
  const a=index[k]
  if(!pair.enabled||!a)return
  for(let j=0;j<a.length;j++){
    const row=a[j]
    pair.input[row[1]]+=row[2]*scale*v[row[0]]
  }
}
export function integratePair(a,d,cut,ids){
  const x=d.plp
  if(!x.enabled)return
  if(!cut.frontalOutputs)plpInput(x,'frontalLocal',a.thirstCandidate.court.front.local)
  if(!cut.plpRecurrence)plpInput(x,'middle',d.membrane)
  d.u[plpMiddle]+=x.input[1]
  const stop=cut.courtRelays||cut.PLP092||ids?.has(first[1])
  if(cut.gradedIntermediates){
    x.rate=stop?0:x.rate-Math.expm1(-.01/.035)*(Math.max(0,Math.tanh(x.input[0]/load))-x.rate)
  }else{
    integrateRelease(x.spikes,0,x.input[0],rate,stop)
    x.rate=stop?0:filterReleases(x.spikes,0,x.rate,.035,rate)
  }
  x.steps++
  // Other consumers sample a view; they never advance a second membrane.
  a.thirstCandidate.launch.rate[plpLaunch]=x.rate
}
export function publishPair(x,dest,cut) {
  if(!x.enabled||cut.noPairedOutput)return
  for(let j=0;j<outgoing.length;j++)dest[j]+=x.rate*outgoing[j]
}
