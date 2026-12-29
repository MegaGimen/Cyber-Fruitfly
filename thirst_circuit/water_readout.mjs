// Values held on the selected tick. No additional neural or muscle update.
// Stimulation in oralCells and transmitter release here have distinct units.
export function waterReadout(a){
  const c=a.thirstCandidate.circuit
  const q=c.gustation,w=a.thermal.fluid
  let left=0,nLeft=0,right=0,nRight=0
  for(const i of c.lb3aIdx){
    if(c.g.nodes[i].side==='L'){left+=c.v[i];nLeft++}
    else if(c.g.nodes[i].side==='R'){right+=c.v[i];nRight++}
    else throw Error('Unknown water afferent side')
  }
  if(!nLeft||!nRight)throw Error('Missing bilateral water afferents')
  return [
    ...q.waterTerminals, q.internalShift,q.ppkGain,...q.waterRelease,
    left/nLeft,right/nRight,a.digest.crop*150,w.pure,w.swallowed-w.pure,w.overflow,
  ]
}
