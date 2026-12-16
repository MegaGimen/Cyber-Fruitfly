import {Memory,names,kc,profile,train,walk,rng,perturb} from './assay.mjs'
import {sensoryTrain} from './sensory.mjs'
import graph from './mushroom.json' with {type:'json'}
const $=id=>document.getElementById(id)
const cn=['3-辛醇','4-甲基环己醇','苯甲醛','乙酸异戊酯','乙酸乙酯','丁酸乙酯','水杨酸甲酯','乙酸戊酯','1-己醇','2-庚酮']
for(const id of ['a','b'])cn.forEach((s,i)=>$(id).add(new Option(s,i)))
$('b').value=1
let m=new Memory(),log=[],rounds=0,busy=false
function draw(a,b,cut){
 const grid=$('grid').getContext('2d')
 grid.clearRect(0,0,864,234)
 let overlap=0
 kc[a].forEach((v,i)=>{
  const u=kc[b][i]
  if(v&&u)overlap++
  grid.fillStyle=v&&u?'#7d57af':v?'#10806c':u?'#c8752b':'#e3e9e3'
  grid.fillRect(i%72*12,Math.floor(i/72)*12,9,9)
 })
 $('shared').textContent='重叠 '+overlap+' 个'
 $('outputs').innerHTML=[a,b].map((i,j)=>{
   const v=m.read(kc[i],cut)
   return '<tr><td>'+(j?'B':'A')+'</td>'+[v.approach,v.avoid,v.value].map(n=>'<td>'+n.toFixed(4)+'</td>').join('')+'</tr>'
 }).join('')
 const totals=m.changes().map(x=>x.n)
 $('changed').textContent=totals.reduce((s,v)=>s+v,0)+' / 2725'
 $('weight').textContent='KC → MBON11　'+(totals[0]+totals[1])+'　　KC → MBON01　'+(totals[2]+totals[3])
}
function run(label,cs){
 if(busy)return
 const a=+$('a').value,b=+$('b').value,n=+$('n').value
 if(a===b){$('notice').textContent='请选择两种不同的气味。';return}
 busy=true
 const cut={feedback:!$('feedback').checked,da:$('da').checked,trace:$('trace').checked,read:$('read').checked}
 const treatment=$('mode').value
 const sign=cs==='omit'?0:['sugar','shadow'].includes(treatment)?(treatment==='sugar'?1:-1):+treatment,delay=+$('delay').value
 const disable=flag=>document.querySelectorAll('button,select,input').forEach(x=>x.disabled=flag)
 disable(true)
 $('notice').textContent='正在模拟训练与 48 次独立的无强化选择…'
 setTimeout(()=>{
  try{
   if(cs){
    if(cs!=='omit'&&['sugar','shadow'].includes(treatment))sensoryTrain(kc[cs==='B'?b:a],treatment,cut,n,m,delay)
    else train(m,kc[cs==='B'?b:a],kc[cs==='B'?a:b],sign,n,cut,delay)
    rounds+=n
   }
   draw(a,b,cut)
   const ctx=$('arena').getContext('2d')
   ctx.clearRect(0,0,860,378)
   ctx.font='bold 24px system-ui';ctx.fillStyle='#176752';ctx.fillText('A  '+cn[a],42,50);ctx.fillStyle='#ae5b1b';ctx.fillText('B  '+cn[b],42,350)
   ctx.strokeStyle='#b4c2b7';ctx.setLineDash([8,7]);ctx.beginPath()
   for(const y of [70,189,308]){ctx.moveTo(32,y);ctx.lineTo(820,y)}
   ctx.stroke();ctx.setLineDash([])
   let A=0,B=0
   const rand=rng(4073)
   for(let i=0;i<48;i++){
    const rev=i%2===1,x=perturb(profile[a],rand),y=perturb(profile[b],rand)
    const trial=walk(m,rev?y:x,rev?x:y,4073+i*997,cut)
    const side=trial.side*(rev?-1:1)
    A+=+(side>0);B+=+(side<0)
    ctx.strokeStyle=side>0?'#08796066':side<0?'#c3691f66':'#71807b55';ctx.lineWidth=2.2
    ctx.beginPath()
    for(const [xx,yy] of trial.path)ctx.lineTo(46+xx*44,189-yy*39.65*(rev?-1:1))
    ctx.stroke()
   }
   const U=48-A-B,score=(A-B)/48
   for(const [k,v] of [['left',A],['mid',U],['right',B]])$(k).style.width=v/48*100+'%'
   $('na').textContent='选择 A　'+A;$('nb').textContent='选择 B　'+B;$('nu').textContent='未选　'+U
   $('delta').textContent=(score>0?'+':'')+score.toFixed(2)
   $('state').textContent='累计训练 '+rounds+' 轮'
   log.unshift({label,treatment,a:names[a],b:names[b],sign:cs?sign:null,cut,delay,n:cs?n:0,A,U,B,score})
   $('log').innerHTML='<table>'+log.map(r=>'<tr><td>'+r.label+'</td><td>'+r.A+'</td><td>'+r.U+'</td><td>'+r.B+'</td><td>'+r.score.toFixed(2)+'</td></tr>').join('')+'</table>'
   $('notice').textContent=label+'完成。测试时无奖惩、无权重更新。'+(cut.read?'当前记忆读出被阻断。':'')
  }finally{busy=false;disable(false)}
 },15)
}
for(const side of ['A','B'])$('teach'+side).onclick=()=>run(({'1':'奖赏 ','-1':'厌恶 ',sugar:'糖 ',shadow:'阴影 '})[$('mode').value]+side,side)
$('omit').onclick=()=>run('无强化呈现','omit')
$('test').onclick=()=>run('测试')
for(const id of ['a','b','read'])$(id).onchange=()=>run('测试')
$('reset').onclick=()=>{m=new Memory();rounds=0;log=[];run('新基线')}
$('export').onclick=()=>{
 const data={log,edges:graph.km.flatMap((r,j)=>r.map(([i,count],k)=>({KC:graph.ids.kc[i],MBON:graph.ids.mbon[j],count,gain:m.g[j][k]})))}
 const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
 const link=document.createElement('a');link.href=url;link.download='fly-memory.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
run('初始基线')
