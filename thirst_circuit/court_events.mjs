import {pairedOutputs} from './plp_pair.mjs'
// Deliver actual spikes to the two DNa12 (aSP22) membranes. A cell is
// owned by exactly one of the central and frontally biased visual banks.
// The anatomy is the same as in court_projection and frontal_vision.
import central from './court_inputs.json' with { type:'json' }
import front from './frontal_network.json' with { type:'json' }
import motor from './engagement.json' with { type:'json' }
import { axonalDelaySteps as delay } from './release_bank.mjs'
const relays = [], visual = []
const seen = new Set()
const check = (src, dest) => {
  const key = src + '/' + dest
  if (seen.has(key)) throw Error('Duplicate DNa12 axon ' + key)
  seen.add(key)
}
const dst=central.groups.engage
if (dst.length !== 2 || dst.some((id,i) => motor.groups.asp[i] !== id)) throw Error('DNa12 ordering')
const e = central.edges['middle>engage']
for (let k=0;k<e.length;k+=3) {
  const target=e[k], pre=e[k+1], n=e[k+2]
  const id=central.groups.middle[pre], c=central.cells[id]
  check(id,dst[target])
  relays.push([pre,target,n*c[3]])
}
for (const [pre,target,weight,n,id,post] of front.edges['local>engage']) {
  const c=front.newCells[pre]
  if (id!==c[0] || post!==dst[target] || Math.abs(weight-n*c[4])>1e-7)
    throw Error('Frontal presynaptic identity, sign or weight')
  check(id,post)
  visual.push([pre,target,weight])
}

const pair = () => new Float64Array(2)
export const timedAfferents = {middle:relays.length,front:visual.length}
export function newPackets() {
  const record=()=>new Float64Array(101)
  const tail=()=>new Float64Array(delay+1)
  return {
    arrivals:[record(),record()], future:[tail(),tail()], emitted:pair(), arrived:pair(),
    remaining:pair(), contacts:pair(), events:pair(), front:pair(), middle:pair(),
    count:pair(), steps:0,
  }
}
function send(z, source, connections, group) {
  if (!source) return
  for (let k=0;k<connections.length;k++) {
    const row=connections[k], i=row[0], count=source.count[i]
    if (!count) continue
    const j=row[1], w=row[2]
    z.count[j]+=count
    z[group][j]+=w*count
    for(let p=0;p<count;p++) {
      const t = source.time[i*5+p]+delay
      z.emitted[j]+=w
      if (t <= 100) z.arrivals[j][t]+=w
      else z.future[j][t-100]+=w
    }
  }
}
export function deliver(z, court, cut) {
  for(let j=0;j<2;j++){
    const a=z.arrivals[j], f=z.future[j]
    a.fill(0)
    a.set(f)
    f.fill(0)
    z.count[j]=z.front[j]=z.middle[j]=0
  }
  if(!cut.courtTo_engage) {
    if(!cut.cutTimedMiddle) {
      send(z,court.convergence?.spikes,relays,'middle')
      const paired=court.convergence?.plp
      if(paired?.enabled&&!cut.noPairedOutput)send(z,paired.spikes,pairedOutputs,'middle')
    }
    if(!cut.frontalOutputs && !cut.cutTimedFront) send(z,court.front?.spikes,visual,'front')
  }
  for(let j=0;j<2;j++) {
    let sum=0, rem=0
    const a=z.arrivals[j], f=z.future[j]
    for(let i=1;i<a.length;i++) sum+=a[i]
    for(let i=1;i<f.length;i++) rem+=f[i]
    z.remaining[j]=rem
    z.contacts[j]=sum
    z.arrived[j]+=sum
    z.events[j]+=z.count[j]
  }
  z.steps++
}
// The graded relays and the legacy solver remain independent audit arms.
// Every unperturbed animal advances both pulse banks exactly once per tick.
export const useCourtEvents = cut => !cut.gradedASP && !cut.gradedIntermediates && !cut.filteredASP
