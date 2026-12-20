// Multirate reduction. The only external input is a sensor packet, no
// position, reward schedule, source identity, hunger label or desired action.
import {mix,clamp} from '../endocrine/brain.mjs'
import {mean} from '../motor/connect.mjs'
const {min,max,tanh,abs,exp,sin}=Math
export function command(a,s,dt,cut){
 const b=a.brain,m=b.environment,f=b.wings
 const lp=(key,value,tau)=>b[key]=mix(b[key],value,tau,dt)
 s.dopamineGain=b.akhr*(1-a.h.tyramine)
 const {stretch}=b.chemistry(s,a.h,cut,dt)
 lp('alarm',cut.escape?0:clamp(1.95*f.startle+.81*b.alarm+1.5*s.expansion),.046)
 // Only anatomical contact or retained fluid can exchange material. Integrate
 // rapidly when a motor state is active; no threshold creates a swallow.
 const inMouth=s.waterFoot+s.sweet+s.waterLips[0]+s.waterLips[1]+b.gustatory+b.mn+s.bolus
 if(inMouth>1e-7){
  a.oral.input(s,cut)
  b.oral(s,stretch,cut)
  b.mouth.write(a.command)
  b.feeding.write(a.command)
 }else{
  b.feeding.batch=null
 }
 a.proboscis=mix(a.proboscis,b.mouth.hinge,.035,dt)
 const touch=max(...s.lipTouch)
 const sense=(cut.tarsus||cut.taste)?0:1
 const probe=cut.reach?0:sense*b.mouth.pump*(1-touch)
 a.probe=mix(a.probe,probe,.12,dt)
 a.lateral=mix(a.lateral,sense*tanh(2*(s.waterPads[0]+s.tarsal[0]-s.waterPads[1]-s.tarsal[1])),.11,dt)
 const adapt=a.odorHistory.update(b.pn,dt,cut)
 lp('food',tanh(b.pn*20)*b.hunger*adapt*(1-s.biT*s.thirst),.058)
 lp('spontaneous',s.noise,.22)
 lp('wander',s.diffuse,.16)
 lp('contact',s.touch,.052)
 b.pauseInput(cut,dt)
 lp('brake',clamp(b.halt+(1-s.wake)+(cut.perBrake?0:b.mouth.pump*(.3+.7*touch))+b.contact*.7),.03)
 // Spatial contrast from the same temperature and humidity pathways.
 m.sense(s,cut)
 m.premotor(b,s,cut)
 const wind=b.compass.step(s,b.pn,cut)
 const steering=(1+.32*b.compass.turnGain)*wind*(.12+.88*b.hunger)*clamp(3*a.odorHistory.on)
 const orient=b.food*tanh(2120*b.olf)*(1-.62*b.compass.confidence)+steering-b.dm5Turn
 const recall=a.memory?.sense(s,dt,cut)??0
 const contrast=s.wallR-s.wallL
 const obstacle=max(s.front,s.wallL,s.wallR)
 const avoid=cut.blind?0:tanh(4*contrast+1.3*b.wander*s.front+2*m.bias)*obstacle
 const signal=cut.DNa02?0:(orient+recall)*m.steerGain+m.turn+1.45*m.sugarTurn*(1-s.biT*s.thirst)
 const direction=(signal+m.explore+3*a.odorHistory.off*b.wander)*(1-abs(avoid))+1.55*avoid
 lp('turnL',max(0,direction),.028)
 lp('turnR',max(0,-direction),.028)
 b.steer=tanh(b.turnL-b.turnR)
 const search=(.51+.16*b.akhr+.08*b.spontaneous)*m.vigor
 lp('advance',cut.walk?0:clamp((search+.39*b.food)*(1-b.brake)*(1-m.brake)+b.alarm),.044)
 lp('landing',clamp(b.contact+b.brake+m.landing+.6*f.reach),.038)
 const u=a.drive
 // Preserve the OA, flight initiation, GF and descending pathways. The
 // high-frequency muscle oscillator is integrated in wing.mjs.
 f.afferents(s,b.legs,cut)
 f.recruit(b,s,cut)
 const motor=s.capacity*s.wake
 u.gait=b.advance*motor
 u.left=b.turnL*motor
 u.right=b.turnR*motor
 u.leg=cut.flight?0:mean(f.jump)*motor
 u.twitch=f.jump;u.raise=f.raise
 u.lift=cut.flight||cut.ifm?0:clamp(f.tonic)*motor
 u.flow=s.flow
 u.capacity=s.capacity
 return u
}
