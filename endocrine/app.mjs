import {interventions} from '../observe/interventions.mjs'
import * as T from '../node_modules/three/build/three.module.js'
import {World,labels,dt,W,H} from './life.mjs'
const $=id=>document.getElementById(id),D=window.habitatData
const {sin,cos,PI,max,min,hypot,round,floor,abs}=Math
const buf=b=>Uint8Array.from(atob(b),v=>v.charCodeAt(0)).buffer
const mesh=buf(D.mesh),poses={}
for(const key of Object.keys(D.poses))poses[key]=new Float32Array(buf(D.poses[key]))
const parts=D.parts.map(p=>{
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(mesh,p.vOff,p.vCount*3),3))
 geometry.setIndex(new T.BufferAttribute(new Uint32Array(mesh,p.iOff,p.iCount),1))
 geometry.scale(10,10,10);geometry.computeVertexNormals()
 const [r,g,b,a]=p.rgba
 const mat=new T.MeshStandardMaterial({color:new T.Color(r,g,b),roughness:.63,opacity:a,transparent:a<1,side:T.DoubleSide})
 return {geometry,mat,i:p.id}
})
function display(id,zoom){
 const renderer=new T.WebGLRenderer({canvas:$(id),antialias:true,alpha:true})
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,300)
 const light=new T.DirectionalLight(0xfff1d4,2.1)
 light.position.set(1,-1,2)
 scene.add(light,new T.HemisphereLight(0xfffdf4,0xa79c87,1.9))
 cam.up.set(0,0,1)
 if(zoom)cam.position.set(5,-9,4)
 else cam.position.set(0,0,150),cam.up.set(0,1,0)
 cam.lookAt(0,0,0)
 function size(){
  const w=$(id).clientWidth,h=$(id).clientHeight
  renderer.setPixelRatio(min(1.65,devicePixelRatio))
  renderer.setSize(w,h,false)
  const cy=zoom?1.42:height/scale/2,cx=cy*w/h
  Object.assign(cam,{left:-cx,right:cx,top:cy,bottom:-cy})
  cam.updateProjectionMatrix()
 }
 return {size,scene,draw:()=>renderer.render(scene,cam)}
}
let width,height,scale
let main,detail
try{main=display('world');detail=display('detail',true)}catch(e){$('warn').textContent='请使用支持 WebGL2 的浏览器打开本地文件。';throw e}
class Body{
 constructor(scene){
  this.root=new T.Group()
  this.b=Array.from({length:D.n},()=>new T.Group())
  for(const part of parts)this.b[part.i].add(new T.Mesh(part.geometry,part.mat))
  this.root.add(...this.b)
  scene.add(this.root)
 }
 set(a,t,close=false){
  const airborne=a.z>.1,move=a.speed>.6&&!airborne&&a.alive
  const k=airborne?'flight':move?'walk':'rest'
  const phase=airborne?a.body.beats/27.25:a.brain.phase/(2*PI)
  const idx=round((phase-floor(phase))*48)%48
  const active=round((.5+.5*sin(t*29))*23)
  const song=a.brain.visual>0?'songL':'songR'
  for(let i=1;i<this.b.length;i++){
   let p=k,j=p==='rest'?0:idx
   if(i>=3&&i<=6&&a.muscle.pump>.18){p='feed';j=round(23*min(1,a.muscle.pump+.12*a.brain.feeding.swallow))}
   if((i===7||i===8)&&!airborne){p='antenna';j=active}
   if((i===9||i===10)&&!airborne){
    if(a.muscle.song>.18){p=song;j=round(11.5+11.5*sin(t*62))}
    else{p='rest';j=0}
   }
   if(a.muscle.groom>.32&&((i>=20&&i<36)||i===2)){p='groom';j=active}
   const poseset=poses[p],o=(j*D.n+i)*7,b=this.b[i]
   b.position.fromArray(poseset,o)
   b.quaternion.set(poseset[o+4],poseset[o+5],poseset[o+6],poseset[o+3])
  }
  this.root.visible=true
  this.root.rotation.set(!a.alive?PI:airborne?-.035*a.turn:0,airborne?-.52:0,close?0:a.yaw,'ZYX')
  this.root.position.set(close?.16:a.x,close?0:a.y,close?.1:2+a.z)
  this.root.scale.setScalar(close?1:1.85)
 }
}
const detailBody=new Body(detail.scene),bodies=[]
const bg=$('garden').getContext('2d'),hud=$('hud').getContext('2d')
function resize(){
 width=$('world').clientWidth;height=$('world').clientHeight
 scale=min(width/(2*W+7),height/(2*H+7))
 for(const c of [bg,hud]){
  const r=min(devicePixelRatio,2)
  c.canvas.width=round(width*r);c.canvas.height=round(height*r);c.setTransform(r,0,0,r,0,0)
 }
 main.size();detail.size()
}
resize();window.addEventListener('resize',resize)
const X=x=>width/2+x*scale,Y=y=>height/2-y*scale
const color=a=>!a.alive?'#787a6d':a.sex==='M'?'#006d67':'#a94068'
let world,chosen,tool,paused=false,paths,manual=false,log,changes,simTime=0
const tools=[['select','观察'],['food','＋ 水果'],['M','＋ 雄蝇'],['F','＋ 雌蝇'],['lure','移动暗点'],['threat','逼近阴影'],['remove','移除']]
function chooseTool(t){
 tool=t
 for(const el of $('tools').querySelectorAll('button'))el.classList.toggle('on',el.dataset.key===t)
 $('notice').textContent=({select:'点选果蝇，查看神经响应',food:'点击放置水果，供成虫或幼虫取食',M:'点击放入雄蝇',F:'点击放入雌蝇',lure:'按住拖动暗点，观察是否跟随',threat:'点击果蝇附近，投下快速扩大的阴影',remove:'点选要移除的食物、暗点或个体'})[t]
}
for(const [key,name] of tools){
 const el=document.createElement('button');el.textContent=name;el.dataset.key=key
 el.onclick=()=>chooseTool(key);$('tools').append(el)
}
const cuts=[['noBalance','关闭左右增益校正'],['larval','阻断幼虫咽泵'],['blind','关闭视觉'],['track','断开追踪中继'],['smell','关闭嗅觉'],['MN9','抑制口器 MN9'],['song','抑制求偶 pIP10'],['pheromone','关闭同伴气味'],['escape','关闭逃逸反射'],['reject','阻断 vpoDN'],['sNPF','阻断 sNPFR'],['AKHR','阻断 AKHR'],['Dh31R','阻断 Dh31R'],['olfA','阻断 LHAD1b2_b 支路'],['olfB','阻断 LHPD4c1 支路'],['DNa02','阻断定向输入'],['halt','阻断停步通路'],['P1','阻断 P1'],['dopamine','阻断求偶多巴胺'],['hearing','阻断听觉'],['pC1','阻断雌蝇 pC1'],['SPR','阻断性肽受体'],['oviIN','阻断 oviIN'],['oviDN','阻断 oviDN'],['copGABA','阻断交配终止抑制群'],['groom','阻断清洁'],['flight','阻断起飞与翼动力'],['walk','断开步行驱动']]
for(const [key,name] of interventions.slice(1))if(!['pam','read','frozen'].includes(key)&&!cuts.some(([k])=>k===key))cuts.push([key,name])
cuts.push(['Gr43a','切断肠道糖输入'],['mdC','抑制咽腔牵张感受'],['MN12','抑制咽腔扩张'],['CEM','阻断嗉囊口收缩'],['BiT','抑制 BiT 候选'],['ISN','抑制 ISN'])
for(const [key,name] of cuts){
 const el=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.id='cut_'+key
 cb.onchange=()=>{world.cut[key]=cb.checked;changes.push([world.t,key,cb.checked])}
 el.append(cb,document.createTextNode(name));$('cuts').append(el)
}
const meters=[['pn','DM1'],['olf','嗅觉差'],['snpfr','sNPFR'],['akhr','AKHR'],['ast','AstC'],['crz','Crz'],['tyrR','TyrR'],['mn','MN9'],['retina','LC10a'],['steer','转向输出'],['halt','停步'],['power','翼动力'],['P1','P1'],['pip','pIP10'],['vpo','vpoDN'],['sag','SAG'],['oviIN','oviIN'],['ovi','oviDN'],['grooming','清洁'],['jump','起跳'],['DNa10','DNa10'],['DNg02','DNg02'],['mn11','吞咽'],['in1','IN1'],['ipc','IPC'],['crop','嗉囊储量']]
const average=x=>x.reduce((t,v)=>t+v,0)/x.length
function measure(a,key){
 const b=a.brain
 switch(key){
  case 'DNa10':return average(b.wings.vertical)
  case 'DNg02':return average(b.wings.drive.subarray(2))
  case 'mn11':return b.feeding.swallow
  case 'in1':return average(b.feeding.in1)
  case 'ipc':return average(a.endocrine.ipc)
  case 'crop':return a.digest.crop
  default:return b[key]
 }
}
$('meters').innerHTML=meters.map(([id,n])=>'<div><div class="line">'+n+'<b id="num'+id+'"></b></div><div class="meter"><i id="bar'+id+'"></i></div></div>').join('')
const hormones={insulin:'胰岛素',akh:'AKH',tyramine:'酪胺信号',dh31:'Dh31',sp:'性肽 SP',satiety:'交配饱足'}
for(const [id,title] of Object.entries(hormones)){
 const l=document.createElement('label')
 l.innerHTML=title+' <b id="hv'+id+'"></b><select aria-label="'+title+'" id="hc'+id+'"><option value="">自然</option><option value="0">0</option><option value="0.5">0.5</option><option value="1">1</option></select>'
 $('hormones').append(l)
 $('hc'+id).onchange=()=>{applyClamps();changes.push([world.t,'clamp',{...world.clamps}])}
}
function applyClamps(){
 world.clamps={}
 for(const key of Object.keys(hormones)){const v=$('hc'+key).value;if(v!=='')world.clamps[key]=Number(v)}
}
$('natural').onclick=()=>{for(const k in hormones)$('hc'+k).value='';applyClamps();changes.push([world.t,'clamp',{}])}
$('protein').oninput=()=>{$('nutrition').textContent=round(100*Number($('protein').value))+'%'}
function reset(){
 const p=$('preset').value
 world=new World(42,p);chosen=1;paths=new Map();manual=false;log=[];changes=[]
 if(p==='social'){world.addFly(-2,6,'F',0,.84);world.addFood(22,-5)}
 for(const [key] of cuts)world.cut[key]=$('cut_'+key).checked
 applyClamps();changes.push([0,"clamp",{...world.clamps}]);changes.push([0,'initial',p,{...world.cut}]);simTime=0
 $('choice').textContent='';$('events').textContent='';chooseTool('select')
 paused=false;$('pause').textContent='暂停'
 if(p==='chase')world.lure={x:6,y:4}
}
$('preset').onchange=reset;$('reset').onclick=reset
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'继续':'暂停'}
$('choice').onchange=()=>{chosen=+$('choice').value}
function pointer(e,drag){
 const rect=$('world').getBoundingClientRect()
 const x=max(-W,min(W,(e.clientX-rect.left-width/2)/scale)),y=max(-H,min(H,(height/2-e.clientY+rect.top)/scale))
 if(drag&&tool!=='lure')return
 changes.push([world.t,tool,x,y,Number($("protein").value)])
 const closest=list=>list.map(a=>[a,hypot(a.x-x,a.y-y)]).sort((a,b)=>a[1]-b[1])[0]
 if(tool==='lure'){world.lure={x,y};manual=true}
 if(tool==='food')world.addFood(x,y,3.4,Number($("protein").value),Number($("sugar").value))
 if(tool==='threat')world.loom(x,y)
 if(tool==='M'||tool==='F'){
  if(world.flies.filter(a=>a.alive).length<8)chosen=world.addFly(x,y,tool,world.rand()*PI*2).id
  else $('notice').textContent='已到 8 只成虫上限'
 }
 if(tool==='select'){const near=closest(world.flies);if(near)chosen=near[0].id}
 if(tool==='remove'){
  const hit=closest([...world.flies,...world.food,...(world.lure?[world.lure]:[])])
  if(!hit||hit[1]>7)return
  const a=hit[0]
  if(a===world.lure){world.lure=null;manual=true}
  if(a.amount!==undefined)world.food=world.food.filter(v=>v!==a)
  if(a.id){
    world.flies=world.flies.filter(v=>v!==a)
    for(const b of world.flies)if(b.partner===a.id){b.partner=0;b.pair=0}
    if(chosen===a.id)chosen=world.flies[0]?.id
  }
 }
}
$('field').onpointerdown=e=>{$('field').setPointerCapture(e.pointerId);pointer(e,false)}
$('field').onpointermove=e=>{if($('field').hasPointerCapture(e.pointerId))pointer(e,true)}
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({seed:42,changes,counters:world.count,events:world.events,history:log})],{type:'application/json'}))
 const link=document.createElement('a');link.href=url;link.download='habitat-log.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function advance(){
 if(!manual&&world.preset==='chase'){
  const t=world.t
  world.lure={x:6+36*sin(.85*t),y:13*sin(2.4*t+.35)}
 }
 world.step()
 if(round(world.t/dt)%4===0)for(const a of world.flies){
  if(!paths.has(a.id))paths.set(a.id,[])
  const h=paths.get(a.id);h.push([a.x,a.y]);if(h.length>120)h.shift()
 }
 if(round(world.t/dt)%10===0){
  log.push([+world.t.toFixed(1),world.flies.map(a=>({id:a.id,sex:a.sex,x:a.x,y:a.y,z:a.z,yaw:a.yaw,energy:a.e,hormones:{...a.h,...world.clamps},command:a.command,behavior:a.mode,signals:Object.fromEntries(meters.map(([k])=>[k,measure(a,k)]))}))])
  if(log.length>6000)log.shift()
 }
}
function disc(c,x,y,r,col){
 c.beginPath();c.arc(x,y,r,0,PI*2);c.fillStyle=col;c.fill()
}
function fruit(f,i){
 const x=X(f.x),y=Y(f.y),r=scale*f.r
 if(f.amount<=0)return
 if($('smoke').checked){
  const g=bg.createRadialGradient(x,y,0,x,y,scale*28)
  g.addColorStop(0,'#f7a82b66');g.addColorStop(.6,'#ebb85628');g.addColorStop(1,'#ffb93300')
  disc(bg,x,y,scale*28,g)
  for(let k=1;k<=2;k++){
   bg.strokeStyle='#d08b344d';bg.setLineDash([3,6]);bg.beginPath();bg.arc(x,y,(6+k*6)*scale,0,PI*2);bg.stroke();bg.setLineDash([])
  }
 }
 bg.save();bg.translate(x,y);bg.rotate(i*1.6)
 disc(bg,1,3,r,'#7843294d')
 disc(bg,0,0,r,'#c36529')
 disc(bg,0,0,r*.94,'#ffdf98')
 for(let j=0;j<10;j++){
  bg.beginPath();bg.arc(0,0,r*.84,.045,.58);bg.lineTo(0,0);bg.fillStyle=['#eb9036','#ffb84f','#ec9b2a'][j%3];bg.fill()
  for(let k=0;k<8;k++)disc(bg,r*(.25+.06*k),r*(.06+.13*((j*31+k*7)%11)/11),r*.025,'#ffeab188')
  bg.rotate(2*PI/10)
 }
 disc(bg,0,0,r*.11,'#fff0bd')
 bg.strokeStyle='#8f4d1b';bg.lineWidth=2.7;bg.beginPath();bg.arc(0,0,r+3,-PI/2,-PI/2+2*PI*f.amount/f.initial);bg.stroke()
 bg.restore()
}
function render(){
 const c=bg;hud.clearRect(0,0,width,height)
 c.fillStyle='#dfe7d8';c.fillRect(0,0,width,height)
 c.save();c.beginPath();c.roundRect(X(-W),Y(H),2*W*scale,2*H*scale,18);c.fillStyle='#f1efdf';c.fill();c.strokeStyle='#98ad92';c.lineWidth=1.5;c.stroke();c.clip()
 for(let x=-50;x<=50;x+=5)for(let y=-30;y<=30;y+=5)disc(c,X(x),Y(y),1,'#b0b9a558')
 world.food.forEach(fruit)
 for(const e of world.brood)if(!e.dead){
  const x=X(e.x),y=Y(e.y)
  c.fillStyle=e.stage==='pupa'?'#934928':'#fffde0';c.strokeStyle='#916130';c.lineWidth=1
  c.beginPath();c.ellipse(x,y,scale*(e.stage==='egg'?.68:1.6),scale*.55,e.stage==='larva'?sin(e.age*6):.48,0,PI*2);c.fill();c.stroke()
  hud.fillStyle='#794f24';hud.font='12px system-ui';hud.fillText(({egg:'卵',larva:'幼虫',pupa:'蛹'})[e.stage],x+7,y-5)
 }
 if(world.lure){const o=world.lure;disc(c,X(o.x),Y(o.y),scale*1.65,'#20313e');disc(c,X(o.x)-3,Y(o.y)-3,scale*.35,'#71939a')}
 if(world.threat){const a=world.threat;disc(c,X(a.x),Y(a.y),min(18,90*(world.t-a.start))*scale,'#28302d72')}
 bodies.forEach(b=>b.root.visible=false)
 for(const [i,a] of world.flies.entries()){
  const x=X(a.x),y=Y(a.y)
  if($('trail').checked){
   const line=paths.get(a.id)||[]
   c.lineWidth=1.8;c.strokeStyle=color(a)+'87';c.beginPath()
   line.forEach(([u,v])=>c.lineTo(X(u),Y(v)));c.stroke()
  }
  c.fillStyle='#45342133';c.beginPath();c.ellipse(x+2+a.z*1.3,y+3+a.z*1.6,scale*2.35,scale*1.05,-a.yaw,0,PI*2);c.fill()
  const b=bodies[i]||=new Body(main.scene);b.set(a,world.t)
  hud.save();hud.translate(x,y)
  const rad=max(13,3.35*scale)
  if(chosen===a.id){
    hud.strokeStyle=color(a);hud.lineWidth=1.5;hud.beginPath();hud.arc(0,0,rad,0,2*PI);hud.stroke()
    hud.save();hud.rotate(-a.yaw);hud.fillStyle=color(a);hud.beginPath();hud.moveTo(rad+7,0);hud.lineTo(rad-1,-4);hud.lineTo(rad-1,4);hud.fill();hud.restore()
  }
  const label=(a.sex==='M'?'♂':'♀')+a.id+' '+labels[a.mode]
  hud.font='bold 12px system-ui';hud.textAlign='center'
  const w=hud.measureText(label).width+13,ly=y<rad+29?rad+15:-rad-14
  const dx=max(w/2+1-x,min(width-x-w/2-1,0))
  hud.fillStyle=color(a);hud.beginPath();hud.roundRect(dx-w/2,ly-11,w,21,6);hud.fill()
  hud.fillStyle='white';hud.fillText(label,dx,ly+4);hud.restore()
 }
 c.restore()
 main.draw()
 const a=world.flies.find(a=>a.id===chosen)||world.flies[0]
 if(a)detailBody.set(a,world.t,true)
 else detailBody.root.visible=false
 detail.draw()
}
function panel(){
 $('clock').textContent=world.t.toFixed(1)+' s'
 const opts=world.flies.map(a=>'<option value="'+a.id+'">'+(a.sex==='M'?'雄':'雌')+'蝇 '+a.id+'</option>').join('')
 if($('choice').innerHTML!==opts)$('choice').innerHTML=opts
 const a=world.flies.find(a=>a.id===chosen)||world.flies[0]
 if(a){chosen=a.id;$('choice').value=a.id}
 $('state').textContent=a?labels[a.mode]:'场地为空'
 $('height').textContent=a?'离地 '+a.z.toFixed(1)+' mm':''
 $('fuel').textContent=a?round(a.e*100)+'%':'—'
 $('energy').style.width=(a?a.e*100:0)+'%'
 $('distance').textContent=a?'累计 '+a.dist.toFixed(0)+' mm':''
 $('velocity').textContent=a?a.speed.toFixed(1)+' mm/s':''
 for(const [key] of meters){
  const val=a?measure(a,key):0
  $('num'+key).textContent=val.toFixed(2);$('bar'+key).style.width=min(abs(val)*100,100)+'%'
 }
 for(const k in hormones)$('hv'+k).textContent=a?(world.clamps[k]??a.h[k]).toFixed(2):'—'
 const st=world.count
 $('stats').innerHTML=[['存活成虫',world.flies.filter(a=>a.alive).length],['进食',st.meals],['配对',st.mates],['产卵',st.eggs],['新成虫',st.births]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
 $('events').innerHTML=world.events.slice(0,12).map(e=>'<div><time>'+e.time.toFixed(1)+' s</time> #'+e.id+'　'+e.note+'</div>').join('')||'<p class="muted">等待事件</p>'
}
let last=performance.now()
function frame(t){
 const elapsed=min(.15,(t-last)/1000);last=t
 if(!paused)simTime+=elapsed*Number($('speed').value)
 while(simTime>=dt){advance();simTime-=dt}
 render();panel();requestAnimationFrame(frame)
}
reset();$('warn').hidden=true
window.labSnapshot=()=>({t:world.t,food:world.food.length,count:{...world.count},n:world.flies.length,cut:{...world.cut},clamps:{...world.clamps},mode:world.flies[0]?.mode})
requestAnimationFrame(frame)
