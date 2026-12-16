import * as T from '../node_modules/three/build/three.module.js'
const $=id=>document.getElementById(id), {mesh,parts,runs}=window.flyData
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer
const buffer=bytes(mesh), stage=$('stage'), select=$('case'), slider=$('time')
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.005,30)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
stage.append(renderer.domElement)
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
scene.background=new T.Color(0xe3e7dd)
scene.fog=new T.Fog(0xe3e7dd,1.15,3.4)
const sun=new T.DirectionalLight(0xffedd0,2)
sun.position.set(.4,-.4,1)
scene.add(sun,new T.HemisphereLight(0xfffcf4,0x9faea2,1.6))
const grid=new T.GridHelper(40,400,0x758d80,0xa8b6af)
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
let yaw=-1.18,tilt=.61,distance=.82,playing=false,run,poses,start
camera.up.set(0,0,1)
function show(){
 const frame=+slider.value,ms=2*(frame+1)
 bodies.forEach((body,i)=>{
  const k=(frame*run.n+i)*7
  body.position.fromArray(poses,k)
  body.quaternion.set(poses[k+4],poses[k+5],poses[k+6],poses[k+3])
 })
 const center=bodies[1].position
 camera.position.set(Math.cos(yaw)*Math.cos(tilt),Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt)).multiplyScalar(distance).add(center)
 camera.lookAt(center)
 renderer.render(scene,camera)
 $('clock').textContent=ms+' ms'
 const [x,y,z]=run.pos[frame]
 $('stim').textContent=run.id==='motor_interrupt'&&ms>600?'E2 输出已断开':run.id==='power_vacuum'&&ms>300?'空气已移除':run.walk?'地面实验':(run.id==='power_idle'||ms<=100)?'无外加刺激':'下行神经元持续刺激中'
 $('height').textContent=z.toFixed(2)+' mm'
 $('travel').textContent=Math.hypot(x,y).toFixed(2)+' mm'
 $('rate').textContent=run.rate[frame].toFixed(1)+' Hz'
 $('support').textContent=run.walk?run.contact[frame].reduce((a,b)=>a+b,0)+' / 6':run.contact[frame]?'接触':'离地'
 const ctx=$('plot').getContext('2d')
 ctx.clearRect(0,0,960,90)
 const X=i=>10+940*i/(run.rate.length-1)
 const curve=(arr,col,scale)=>{ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();arr.forEach((y,i)=>ctx.lineTo(X(i),84-y*scale));ctx.stroke()}
 curve(run.rate,'#147a71',74/Math.max(1,...run.rate))
 curve(run.pos.map(a=>a[2]),'#b46430',74/Math.max(3,...run.pos.map(a=>a[2])))
 ctx.fillStyle='#203637';ctx.fillRect(X(frame),0,2,90)
}
runs.forEach((r,i)=>select.add(new Option(r.title,i)))
function load(){stop();run=runs[+select.value];
 $('rateTitle').textContent=run.walk?'左前腿运动神经元':'翅膀动力肌神经元均值'
 $('supportTitle').textContent=run.walk?'承重足数':'地面接触'
 $('notes').textContent=run.walk?(run.id==='walk_native'?'提取的局部神经回路直接驱动腿部肌肉，没有出现协调步态。':'恒定刺激 DNg100。运动神经元提供步行节律，六足协调与关节轨迹由外部模型提供。'):'全中枢神经网络控制动力肌。起跳快速通路、前足卸载条件、翼拍形状与姿态反馈由模型补充。'
 slider.max=run.rate.length-1;poses=new Float32Array(bytes(run.poses));show()}
select.onchange=()=>{slider.value=0;load()}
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
stage.onwheel=e=>{e.preventDefault();distance=Math.min(2,Math.max(.2,distance*Math.exp(.001*e.deltaY)));show()}
function resize(){camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight);show()}
load();resize();window.onresize=resize
