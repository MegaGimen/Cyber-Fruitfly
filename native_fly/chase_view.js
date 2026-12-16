import * as T from '../node_modules/three/build/three.module.js'
const $=id=>document.getElementById(id), {mesh,parts,runs}=window.flyData
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
const buffer=bytes(mesh), stage=$('stage'), select=$('case'), slider=$('time')
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.005,30)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
stage.append(renderer.domElement)
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
scene.background=new T.Color(0xe3e7dd)
scene.fog=new T.Fog(0xe3e7dd,6,13)
const sun=new T.DirectionalLight(0xffedd0,2)
sun.position.set(.4,-.4,1)
scene.add(sun,new T.HemisphereLight(0xfffcf4,0x9faea2,1.6))
const grid=new T.GridHelper(32,128,0x758d80,0xa8b6af)
grid.rotation.x=Math.PI/2
scene.add(grid)
const bodies=Array.from({length:runs[0].n},()=>new T.Group())
for(const p of parts){
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,p.vOff,p.vCount*3),3))
 geo.setIndex(new T.BufferAttribute(new Uint32Array(buffer,p.iOff,p.iCount),1))
 geo.computeVertexNormals()
 const [r,g,b,a]=p.rgba
 const mat=new T.MeshStandardMaterial({color:new T.Color(r,g,b),transparent:a<1,opacity:a,roughness:.55,side:T.DoubleSide})
 bodies[p.id].add(new T.Mesh(geo,mat))
}
scene.add(...bodies)

const target=new T.Mesh(new T.SphereGeometry(.135,32,24),new T.MeshStandardMaterial({color:0x512414}))
scene.add(target)
const ring=new T.Mesh(new T.RingGeometry(.153,.17,48),new T.MeshBasicMaterial({color:0xb8592f,side:T.DoubleSide}))
scene.add(ring)
let yaw=-1.54,tilt=1.12,distance=2.05,playing=false,run,poses,start,follow=false
camera.up.set(0,0,1)
function show(){
 const frame=+slider.value,ms=8*frame
 bodies.forEach((body,i)=>{
  const k=(frame*run.n+i)*7
  body.position.fromArray(poses,k)
  body.quaternion.set(poses[k+4],poses[k+5],poses[k+6],poses[k+3])
 })

 const [x,y]=run.target[frame],center=bodies[1].position.clone()
 target.position.set(x,y,.135);ring.position.set(x,y,.002)
 const len=center.distanceTo(target.position)
 if(!follow)center.lerp(target.position,.5)
 const zoom=follow?distance*.51:distance*Math.max(1,1.3*len/stage.clientWidth*stage.clientHeight)
 camera.position.set(Math.cos(yaw)*Math.cos(tilt),Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt)).multiplyScalar(zoom).add(center)
 camera.lookAt(center)
 renderer.render(scene,camera)
 $('clock').textContent=ms+' ms'
 $('stim').textContent=run.id.endsWith('blind')?'视觉通路已关闭':run.id.startsWith('veer')&&ms>=400?'目标路径已分叉':''
 const [px,py]=run.p[frame],err=run.error[frame]*180/Math.PI
 $('error').textContent=(err>0?'左 ':'右 ')+Math.abs(err).toFixed(1)+'°'
 $('dist').textContent=(Math.hypot(x-px,y-py)*10).toFixed(1)+' mm'
 $('turn').textContent=run.turn[frame].toFixed(3)
 $('score').textContent=run.score.toFixed(1)+'°'
 const ctx=$('plot').getContext('2d')
 ctx.clearRect(0,0,960,178)
 const all=run.p.concat(run.target)
 const lim=Math.max(1.4,...all.map(a=>Math.abs(a[1])))
 const scale=Math.min(98,79/lim),X=x=>45+x*scale,Y=y=>89-y*scale
 ctx.font='14px system-ui';ctx.fillStyle='#607274';ctx.lineWidth=1
 for(let i=0;i<10;i++){ctx.beginPath();ctx.strokeStyle='#ecefe9';ctx.moveTo(X(i),0);ctx.lineTo(X(i),178);ctx.stroke();ctx.fillText(i*10,X(i)+4,170)}
 const line=(data,color,n)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=3;data.slice(0,n).forEach(([x,y])=>ctx.lineTo(X(x),Y(y)));ctx.stroke()}
 ctx.setLineDash([4,6]);line(run.target,'#c3c8be',250);ctx.setLineDash([])
 line(run.target,'#b46430',frame+1);line(run.p,'#147a71',frame+1)
 ctx.beginPath();ctx.fillStyle='#a44a1c';ctx.arc(X(x),Y(y),6,0,Math.PI*2);ctx.fill()
 ctx.save();ctx.translate(X(px),Y(py));ctx.rotate(-run.angle[frame]);ctx.fillStyle='#07594b';ctx.beginPath();ctx.moveTo(12,0);ctx.lineTo(-7,7);ctx.lineTo(-4,0);ctx.lineTo(-7,-7);ctx.fill();ctx.restore()
}
runs.forEach((r,i)=>select.add(new Option(r.title,i)))
function load(){
 stop();run=runs[+select.value];poses=new Float32Array(bytes(run.poses))
 $('notes').textContent=(run.id.startsWith('full')?'165,122 个节点的脉冲模型':'283 个细胞的局部视觉模型')+'。目标在视觉中是水平暗斑，步行由持续刺激和六足协调模板维持。目标的世界坐标只用于生成视觉、评分和回放。每帧间隔 8 ms。'
 show()
}
stage.ondblclick=()=>{follow=!follow;show()}
select.onchange=load
function stop(){playing=false;$('play').textContent='播放'}
function animate(now){
 if(!playing)return
 slider.value=Math.max(0,Math.floor((now-start)/32))
 show()
 if(+slider.value===+slider.max)stop()
 else requestAnimationFrame(animate)
}
$('play').onclick=()=>{
 if(playing)return stop()
 if(+slider.value===+slider.max)slider.value=0
 playing=true;start=performance.now()-slider.value*32
 $('play').textContent='暂停';requestAnimationFrame(animate)
}
slider.oninput=()=>{stop();show()}
stage.onpointerdown=e=>stage.setPointerCapture(e.pointerId)
stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId)){yaw-=e.movementX*.01;tilt=Math.max(.02,Math.min(1.55,tilt+e.movementY*.01));show()}}
stage.onwheel=e=>{e.preventDefault();distance=Math.min(6,Math.max(.45,distance*Math.exp(.001*e.deltaY)));show()}
function resize(){camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight);show()}
load();resize();window.onresize=resize
