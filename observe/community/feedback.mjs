// Re-render only the selected readout. The worker owns all model state.
const central = !!window.assets.central
const $ = (id) => document.getElementById(id)
const out = (el, s) => {
  if (el.textContent !== s) el.textContent = s
}
const ratio = (v) => (v == null ? '—' : v.toFixed(3))
const percent = (v) => (v == null ? '—' : (v * 100).toFixed(1) + '%')
export const volume = (v) => {
  if (v == null) return '—'
  if (v > 0 && v < 0.001) return v < 0.000001 ? '<0.001 pL' : (1000 * v).toFixed(3) + ' pL'
  return v.toFixed(3) + ' nL'
}
function line(parent, label, tip = '') {
  const e = document.createElement('div')
  e.className = 'row'
  const t = document.createElement('span'),
    b = document.createElement('b')
  t.textContent = label
  b.textContent = '—'
  if (tip) e.title = tip
  e.append(t, b)
  parent.append(e)
  return (v) => out(b, v)
}
function pair(parent, name, tip = '') {
  const r = document.createElement('div')
  r.className = 'optPair'
  r.title = tip
  const label = document.createElement('span')
  label.textContent = name
  const a = document.createElement('b'),
    b = document.createElement('b')
  r.append(label, a, b)
  parent.append(r)
  return (d, kind = ratio) => {
    for (const [i, n] of [a, b].entries()) {
      const v = d?.[i]
      out(n, kind(v))
      n.style.setProperty('--level', (v == null ? 0 : Math.min(1, Math.max(0, v))) * 100 + '%')
    }
  }
}
const wet = $('wetData')
const rh = pair(wet, 'RH %', '上次感觉采样时两根触角处的相对湿度，单位为百分比')
const g8 = pair(wet, 'IR8a', '湿度上升时，缺水状态可以导致低于基线的响应')
const g68 = pair(wet, 'IR68a', '湿感受器群体相对活动')
const g40 = pair(wet, 'IR40a', '干感受器群体相对活动')
const stages = $('wetMouth')
const foot = line(stages, '足端触水'),
  lip = line(stages, '唇瓣触水')
const oral = line(stages, '口中水量', '独立水源带来的实际口腔残液，外侧累计饮水只计吞入部分')
const ph = line(stages, 'PhG3 / 4', '咽部水味候选传入，显示上一次口腔积分的水量占比')
const entry = line(stages, '入口舒张', '嗉囊入口的相对开放程度，1 减去 CEM 平均活动')
const swallowing = line(stages, '累计吞水', '纯水实际进入消化道的累计量')
const contactStage = $('sampledMouth')
const level = line(
  contactStage,
  '最低唇高',
  '贴近液盘时的网格最低高度，优先显示抽吸前姿态。平盘液面位于 0.25 mm，液滴高度随剩余体积变化。',
)
const rightNow = line(contactStage, '唇瓣接触', '与可取液表面接触的唇瓣')
const fresh = line(contactStage, '本步取液', '本次从液盘取出的液量，含糖液和纯水')
const meal = $('meal')
const liquid = line(
  contactStage,
  '液源',
  '唇瓣感觉采样时接触的液盘。下方的口腔和吞咽量仅计液体真正移动的部分。',
)
const residue = line(meal, '口中总量', '当前留在口中的纯水和食物合计量')
const downFood = line(meal, '本步吞食', '当前 10 毫秒内从口腔进入消化道的食物体积')
const downWater = line(meal, '本步吞水', '当前 10 毫秒内从口腔进入消化道的纯水体积')
const pump = line(meal, '口器驱动', '口器局部回路的相对活动')
const tarsus = line(meal, '足端甜味', '足端接受的甜味刺激，取最强一侧')
const tongue = line(meal, '唇瓣甜味', '口器接受的甜味刺激')
const probesTaste = document.createElement('div')
probesTaste.id = 'tasteSignals'
probesTaste.className = 'read'
probesTaste.hidden = true
meal.before(probesTaste)
const chamberSignals = [
  ['足端上行', ['LgAG2']],
  ['足端局部', ['LgLG4']],
  ['唇瓣糖味', ['LB3b', 'LB3c']],
  ['Fdg', ['GNG588']],
  ['MN9', ['MN9']],
  ['MN4a / b', ['MN4a', 'MN4b']],
  ...(central ? [['唇瓣张开 MN7', ['MN7']]] : [['MN6 / 7', ['MN6', 'MN7']]]),
]
const writers = chamberSignals.map(([k, group]) =>
  line(
    probesTaste,
    k,
    group.join('、') +
      (central
        ? ' 在本步的中枢放电次数'
        : window.assets.integrated
          ? ' 在统一局部回路中的连续活动 (0–1)'
          : ' 在本步的放电次数，只统计独立甜味子图'),
  ),
)
const wetAfferents = line(
  probesTaste,
  '水味 LB3a',
  central
    ? '17 个 LB3a 感受器在本步的总脉冲数'
    : '唇瓣两侧 17 个候选水味感受器的平均连续活动 (0–1)',
)
const caloric = line(probesTaste, '唇瓣调制', '按营养状态和受体响应估计的高浓度唇瓣甜味末端相对传递能力')
const depth = line(
  probesTaste,
  '头胸间隙',
  '碰撞体到液滴的近似间距，负值提示重叠。实际形态的离线复核使用完整三角网格。',
)
const wing = $('wingData')
const wingLength = line(
  $('wingSize'),
  '相对翅长',
  '从翅铰链算起，按完全展开时的长度归一。前缘和气动力使用同一比例。',
)
const names = ['前足', '中足', '后足', '翅缘']
const cover = names.map((t) => pair(wing, t, '相同部位触及同伴的取样点占比'))
const spike = $('touchCounts')
const probes = ['WG1', 'LgLG2', 'AN05B102d', 'ANXXX151', 'LHAV4a4', 'DA1_lPN', 'v2LN36', 'VA1v_adPN']
const counts = probes.map((k) => line(spike, k, '本帧该组的脉冲总数，时间窗 10 ms'))
const grid = $('contactGrid'),
  ctx = grid.getContext('2d')
function paint(points) {
  ctx.clearRect(0, 0, grid.width, grid.height)
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 40; j++) {
      const hit = points?.[30 + 40 * i + j]
      ctx.fillStyle = hit ? '#bc522d' : points ? '#aebdb8' : '#dde7e1'
      ctx.fillRect(4 + j * 8, 5 + i * 20, 6, 14)
    }
  }
}
function contact(v) {
  return v == null ? '—' : v > 0 ? '有' : '无'
}
const shared = document.createElement('div')
shared.id = 'common'
shared.className = 'read'
shared.hidden = true
const indicators = [
  ['网络', (t) => (t.shared ? '多感官' : '味觉代理')],
  ['本步脉冲', (t) => t.fired],
  ['本步放电细胞', (t) => t.active],
  ['感器脉冲', (t) => t.afferent],
  ['运动端脉冲', (t) => t.efferent],
  ['至今放电细胞', (t) => t.distinct],
  ['刚毛接触数', (t) => t.activeBristles],
  ['刚毛脉冲', (t) => t.bristle[0] + t.bristle[1]],
  ['MN6', (t, q) => q?.taste?.count.MN6],
  ...['LB3a', 'GNG175', 'GNG229', 'GNG087', 'GNG089', 'MN9', 'MN7'].map((name, j) => [
    ['水味 LB3a', 'Usnea', 'Phantom', 'Scapula', 'GNG089', 'MN9', 'MN7'][j],
    (t, q) => q?.taste?.count[name],
  ]),
  ...['PPL101', 'MBON11', 'CRE021', 'AVLP727m'].map((name) => [name, (t) => t.cluster[name]]),
]
const drawCentral = central
  ? indicators.map(([name, read]) => [line(shared, name, '每个身体步为 10 毫秒，按实际放电计数'), read])
  : []
if (central) $('moisture').before(shared)
const circuit = document.createElement('div')
circuit.id = 'circuit'
circuit.className = 'read'
circuit.hidden = true
const localNames = [
  '运动整合 LPLC1',
  '减速 PLP219',
  '视觉制动',
  '逼近 LC16',
  '视觉后退',
  '后退 MDN',
  '左转驱动',
  '右转驱动',
  '前进驱动',
  '甜味中继',
  '水味中继',
  '综合伸吻驱动',
  '口器伸出',
  '泵活动',
]
const writeCircuit = window.assets.integrated
  ? localNames.map((label) => line(circuit, label, '模型活动量，非放电频率'))
  : []
if (window.assets.integrated) $('moisture').before(circuit)
const maintenance = document.createElement('div')
maintenance.id = 'maintenance'
maintenance.className = 'read'
maintenance.hidden = true
const maintenanceLines = [
  '头部灰尘', '左背灰尘', '右背灰尘',
  '触角下行 aDN', '前腿清洁 DNg12', '胸部清洁 MGT',
  '前段制动 BRK', '中段制动 BRK', '后段制动 BRK',
  '步行 DNg100', '前腿抬起', '左后腿抬起', '右后腿抬起',
  '头部累计清除', '背部累计清除',
].map((name) => line(maintenance, name, '连续活动或归一化负荷'))
if (window.assets.integrated) $('moisture').before(maintenance)
// Only the selected 10-ms frame is read. No back-calculation from
// camera position, captions or scene identity.
const waterTip=i=>i<2?'前足水感细胞身份尚未确认。数值是同侧输入的估算值。':
  i<4?'唇部水感末梢的刺激响应，以 100 Hz 为单位。':
  i===4?'由当前体水估算的相对变化，单位为 mOsm。':
  i===5?'高渗和普通人工血淋巴试验给出的相对钙响应，经插值得到的假设释放增益。':
  i<8?'进入水感神经的释放信号，包含受器适应与渗透状态调节。':
  i<10?'该侧 LB3a 水感神经元的平均膜活动。':
  i===10?'嗉囊中尚未排空的液体量。':
  i===13?'模拟体水超过储存容量的累计水量。模型没有对排泄过程单独求解。':
  '实际吞入的水，按纯水和食物中的水分分别累计。'
const airTip=i=>i===0?'97 个 LPLC4 在当前 10 毫秒内的模型放电总数。':
 i===9?'左右前足伸展方向的拮抗肌活动差，按同侧肌群的最大活动归一化。':
 i===10?'两只前足最前端的平均纵向位置。以身体中心为原点，正方向朝前。未采样时显示横线。':
 i===12||i===13?'该侧跳肌的实际模拟收缩，脚离地也可以收缩。':
 i===14?'当前 10 毫秒内，中足蹬地产生的速度增量大小，沿足端到质心的方向。':
 i===15?'累计有承重传力的帧数。两侧同时发力算一次。':
 i===16?'已经满足高度、支撑和持续气动力判据的次数。':
 '同组单细胞的当前峰值。神经活动为归一化模型值。'
const airValue=(i,v)=> v==null?'—':i===0||i===15||i===16?String(v):v!==0&&Math.abs(v)<.001?v.toExponential(1):ratio(v)
const organHelp={
  contactCells:[
    '左侧 23 根刚毛中，当前估计有机械偏转的根数。位置为同侧推定，偏转由入液深度估计。',
    '右侧 17 根刚毛中，当前估计有机械偏转的根数。两侧数量来自同一雄性标本。',
    '刚才的 10 毫秒开始时，左唇瓣的网格是否接触盘面或液滴。仅触毛接触不计。',
    '刚才的 10 毫秒开始时，右唇瓣的网格是否接触盘面或液滴。仅触毛接触不计。',
    '最近一个 10 毫秒积分步从盘中实际抽入的液体，单位为纳升。',
    '最近一个 10 毫秒积分步进入消化道的液体。离开液面后仍可能吞下口中余液。',
    '本步结束时暂存在口中的液体。累计取液和吞入可查看「吞咽与吸收」。',
    '咽部机械感受器 aPhM 的峰值。当前模型根据上一时刻的充液程度估算形变。',
    'GNG054 的平均膜活动。收到部分唇部刚毛的直接投射，模型采用抑制性输出。',
    'GNG252 的平均膜活动。咽部机械感受器向它投射，模型采用兴奋性输出。',
    'GNG094 的平均膜活动。它接收多种输入，单独这个读数不能判定饱足。',
    'Roundup 的平均膜活动。它向多组口器运动神经投射。',
    'MN9 平均膜活动，驱动口器近端前伸。',
    'MN4a 与 MN4b 分组平均活动，驱动口器中段伸展。',
    'MN6 平均膜活动，改变两侧唇瓣的伸出角度。',
    '左侧 MN7 的平均膜活动。来自味觉中继与刚毛的电流在同一颗神经元汇合。',
    '右侧 MN7 的平均膜活动。直接的刚毛连接左右不对称。',
    '按口器关节与两侧唇瓣姿态估计的开度，范围为 0 到 1。是否真的取到液体请看本步取液。',
  ],
  tractCells:[
    '累计从各液体来源取走的体积，含暂留口中的部分。',
    '还在咽泵的液体，移开嘴后也可能继续吞咽。',
    '累计从口中吞进消化道的糖液与纯水总量。',
    '吞入后先进入嗉囊的累计体积。',
    '不经过嗉囊，直接进中肠的累计体积。分流比例为生理模型估计。',
    '从嗉囊转到中肠的累计体积。',
    '嗉囊内当前全部液体，按进入和排出相减。',
    '当前嗉囊内的水分，仍不能被身体吸收。',
    '当前已到中肠且还未吸收的水分。',
    '从两种来源累计吸收的水分，包括后来蒸发或超出储量的部分。',
    '超过身体储水量的累计水分。该值不能视为实际排泄次数。',
    '累计吞入的蔗糖物质的量。无热量甜液不计作蔗糖。',
    '累计吸收的蔗糖当量。消化过程按营养物质转运估计。',
    '根据当前存量估计的嗉囊收缩频次。单次通过体积未实测。',
    '前肠传入第 6 组的平均活动。Gr43a 身份为候选。',
    '4 个 IN1 神经元平均活动，接受咽部与前肠信号。',
    '6 个嗉囊入口运动神经元的平均活动。受 IN1 抑制。',
    'CEM 所控制的入口松弛度。是否有液体通过还取决于实际泵送。'
  ],
  wingCells:[
    '本步六足的受力采样均值，取样先于运动更新。',
    '五个 AN06B002 上行神经元平均活动，接收足部接触反馈。',
    'IN17B006，标本编号 800593。可能抑制翅部感觉末端。',
    'IN17B006，标本编号 800826。可能抑制翅部感觉末端。',
    '左翅四个 SNpp30 的感受器输入，来自振幅估计。','右翅四个 SNpp30 的感受器输入，来自振幅估计。',
    '左侧在抑制后的末端输出。受体作用仍属推测。','右侧在抑制后的末端输出。受体作用仍属推测。',
    '4 个 AN19B001 升翅相关中继的当前平均活动。',
    'DNg02 和 DNa08 下行细胞平均活动。',
    '到 DNp07 的章鱼胺输入份额。没有用体内浓度换算。',
    '按照中央运动反馈估计的 DNp10 膜电位偏移。',
    'DNp07 当前视觉敏感度，飞行参考值为 1。',
    'DNp10 当前视觉敏感度，飞行参考值为 1。',
    '10 个背纵肌运动神经元在本步发出的脉冲总数。',
    '14 个背腹肌运动神经元在本步发出的脉冲总数。',
    '当前的归一化振幅，不能据此单独确认折翼。',
    '当前 10 毫秒内的平均气动力。'
  ],
}
function organValue(key,i,v){
  if(v==null)return '—'
  if(key==='contactCells'){
    if(i<=1)return String(v)
    if(i===2||i===3)return v?'是':'否'
  }
  if(key==='wingCells'&&(i===14||i===15))return String(v)
  if(Math.abs(v)<1e-11)return '0.000'
  return Math.abs(v)<.001?v.toExponential(1):ratio(v)
}
const localPanels={
 contactCells:[
  '左侧触毛 · 根','右侧触毛 · 根','左唇接触','右唇接触',
  '本步取液 · nL','本步吞入 · nL','口中余液 · nL','咽部牵张',
  'GNG054','GNG252','GNG094','GNG108',
  '伸喙 MN9','中节 MN4','伸唇 MN6','左展 MN7','右展 MN7','口器开度',
 ],
 tractCells:[
  '累计取液 · nL','仍在口中 · nL','累计吞入 · nL','进入嗉囊 · nL','直入中肠 · nL','嗉囊排出 · nL',
  '嗉囊存液 · nL','嗉囊含水 · nL','待吸收水 · nL','累计吸收水 · nL','超过储量 · nL',
  '吞入糖 · nmol','吸收糖 · nmol','P5 收缩 · 次/分','前肠传入 StN6','摄食中继 IN1','入口运动 CEM','嗉囊入口松弛',
 ],
 wingCells:[
  '足端负荷','触地 AN06B002','IN17B006 · A','IN17B006 · B',
  '左翅感受','右翅感受','左末梢释放','右末梢释放',
  '升翅 AN19B001','翅下行活动','DNp07 章鱼胺','DNp10 偏移 · mV','DNp07 视觉增益','DNp10 视觉增益',
  '背纵肌脉冲','背腹肌脉冲','振翅幅度','气动力 · µN',
 ],
 airCells:[
   'LPLC4 脉冲','视觉中继 PS058','DNp07','DNp10','DNp47','DNg79','DNb05',
   '兴奋 IN12A001','抑制 IN12B018','前足伸展','前足位置 · mm','跳肌中继 GFC2',
   '左跳肌收缩','右跳肌收缩','蹬地 Δv · mm/s','累计蹬地','累计离地',
 ],
 waterCells:[
  '左前足水感代理','右前足水感代理','左唇水感','右唇水感',
  '渗透压差 · mOsm','末梢增益','左末梢释放','右末梢释放',
  '左 LB3a','右 LB3a','嗉囊 · nL','纯水 · nL','食物含水 · nL','超出容量 · nL',
 ],
 oralCells:[
  '左 DNg100 · Hz','右 DNg100 · Hz','停步 Foxglove','停步 Bluebell',
  '左前足甜味','右前足甜味','左侧水味输入','右侧水味输入',
  '左 MN9','右 MN9','左 MN2','右 MN2','口器偏转 · °','口器开度',
  '待吸收水 · nL','已吸收水 · nL','蒸发水 · nL',
 ],
 flightCells:[
   '章鱼胺 OA 均值','OA 峰值','PAM 受体占用','起飞下行均值','展翅 AN19B001','起跳 AN18B001','跳肌神经','翼行程','足端承重',
   '左前足 mm/s','右前足 mm/s','左中足 mm/s','右中足 mm/s','左后足 mm/s','右后足 mm/s','累计飞行次数',
   '巨纤维 GF 峰值','长通路下行峰值','触地上行 AN06B002','飞行下行均值','飞行中继均值','放电毫秒数 / 10','胸部振动 · Hz','气动力 · µN',
 ],
 court:[
   ['嗅觉 VA1v',0],['接触上行 vAB3',1],['抑制 mAL',2],['pC1 14a',5],['pC1 16a',6],['pIP10 左',8],['pIP10 右',9],
   ['左翅伸展',18],['右翅伸展',19],['声压代理',20],['aSP22 模型 Hz',21],['伸喙积分',22],['弯腹积分',23],['抬腿积分',24],
   ['口器伸展',25],['左唇触同伴',28],['右唇触同伴',29],['腹部弯曲',17],['接合压力',30],
 ],
 displayCells:['足端 7-T 通路','触毛输入','MBON11','CRE021','Tk 候选','AIP / CL062','AVLP491','AVLP710m','DNpe050','DNp60','IN19B007','步行电流 1','步行电流 2','左翼力矩代理','右翼力矩代理'],
}
const detailPanels=Object.entries(localPanels).map(([key,labels])=>{
  const host=document.createElement('div')
  host.id=key
  host.className='read'
  host.hidden=true
  const render=labels.map((value,i)=>{
    const [label,index]=Array.isArray(value)?value:[value,i]
    const tip=organHelp[key]?organHelp[key][i]:key==='airCells'?airTip(i):key==='waterCells'?waterTip(i):key==='flightCells'&&i===21?'当前 10 毫秒内至少一个动力肌运动神经元放电的毫秒数。':key==='flightCells'&&i===23?'本帧平均翼部气动力。飞行还要求持续离地、上升和足够的支撑。':key==='oralCells' ? (i<2?'胸部节律网络的下行神经放电率估计。':i===6||i===7?'唇瓣水味与同侧前足水味代理的合并输入。前足细胞身份未确定。':i===12?'正值向左，负值向右。':i>=14?'食物中的水和纯水均可进入消化道。已吸收水和蒸发水为累计量。':'本帧归一化的活动或身体读数。') : key==='displayCells'?'候选回路活动。数值不能单独判定攻击。':key==='court'?'积分为衰减加权脉冲数。接触与接合分开记录。':'足端为带方向的速度输入。其他数值为本帧的模型活动和身体状态。'
    const write=line(host,label,tip)
    return row=>write(organHelp[key]?organValue(key,i,row[index]):key==='airCells'?airValue(i,row[index]):key==='flightCells'&&(i===15||i===21) ? String(row[index]) : ratio(row[index]))
  })
  if(window.assets.integrated)$('moisture').before(host)
  return {host,key,render}
})
export function updateFeedback(which, a) {
  let showing=false
  for(const {host,key,render} of detailPanels){
    host.hidden=!(which===key&&a?.[key])
    if(!host.hidden){
      showing=true
      for(const write of render)write(a[key])
    }
  }
  if(showing){
    maintenance.hidden=circuit.hidden=$('moisture').hidden=$('margin').hidden=shared.hidden=true
    return true
  }
  maintenance.hidden = !(which === 'maintenance' && a?.maintenance)
  if (!maintenance.hidden) {
    circuit.hidden = $('moisture').hidden = $('margin').hidden = shared.hidden = true
    maintenanceLines.forEach((write, i) => write(ratio(a.maintenance[i])))
    return true
  }
  const showCircuit = which === 'circuit' && !!a?.circuit
  circuit.hidden = !showCircuit
  if (showCircuit) {
    $('moisture').hidden = $('margin').hidden = shared.hidden = true
    writeCircuit.forEach((write, i) => write(a.circuit[i].toFixed(3)))
    return true
  }
  const panel = central && which === 'common' && !!a
  shared.hidden = !panel
  if (panel) {
    $('moisture').hidden = true
    $('margin').hidden = true
    for (const [update, read] of drawCentral)
      update(a.central ? String(read(a.central, a.feedback) ?? '—') : '—')
    return true
  }
  const tasting = which === 'taste' && !!a
  const head = (which === 'drinking' || tasting) && !!a,
    limb = which === 'margin' && !!a
  $('moisture').hidden = !head
  $('margin').hidden = !limb
  if (!head && !limb) return false
  const q = a.feedback
  if (head) {
    probesTaste.hidden = !tasting
    wet.hidden = tasting
    wet.previousElementSibling.hidden = tasting
    stages.hidden = tasting
    if (tasting) {
      const t = q?.taste
      const isRate = t?.mode === 'rate'
      probesTaste.dataset.mode = isRate ? 'rate' : 'spike'
      for (let k = 0; k < writers.length; k++) {
        const keys = chamberSignals[k][1]
        if (!t) {
          writers[k]('—')
          continue
        }
        const vals = keys.map((c) => t.count?.[c]).filter((v) => typeof v === 'number' && Number.isFinite(v))
        if (!vals.length) {
          writers[k]('—')
        } else if (isRate) {
          writers[k]((vals.reduce((s, x) => s + x, 0) / vals.length).toFixed(3))
        } else {
          writers[k](String(vals.reduce((s, x) => s + x, 0)))
        }
      }
      wetAfferents(t && Number.isFinite(t.water) ? (central ? String(t.water) : isRate ? ratio(t.water) : ratio(t.water / 17)) : '—')
      caloric(t && t.gain?.length && Number.isFinite(Math.max(...t.gain)) ? ratio(Math.max(...t.gain)) : '—')
      depth(t?.gap != null ? t.gap.toFixed(3) + ' mm' : '—')
    }

    rh(q?.humidity, (v) => (v == null ? '—' : v.toFixed(1)))
    g8(q?.ir8)
    g68(q?.moist)
    g40(q?.dry)
    foot(contact(q?.foot))
    lip(contact(q && Math.max(...q.lips)))
    oral(volume(q?.water))
    ph(ratio(q?.pharynx))
    entry(ratio(q?.entry))
    swallowing(volume(q?.waterNL))
    const sample = q?.jaw
    const j = sample?.valve ?? sample
    level(j ? j.low.toFixed(3) + ' mm' : '—')
    rightNow(
      j && j.hit.some((k) => k >= 0)
        ? j.hit.every((k) => k >= 0)
          ? '两侧'
          : j.hit[0] >= 0
            ? '左'
            : '右'
        : q
          ? '无'
          : '—',
    )
    fresh(q ? volume(sample?.amount ?? 0) : '—')
    const m = q?.meal
    liquid(!m ? '—' : m.type === 'water' ? '纯水' : m.type === 'food' ? '食物' : '无')
    residue(volume(m?.volume))
    downFood(volume(m?.food))
    downWater(volume(m?.water))
    pump(ratio(m?.pump))
    tarsus(ratio(m?.foot))
    tongue(ratio(m?.lips))
  } else {
    wingLength(percent(a.pose.wingRatio))
    paint(q?.edge)
    cover.forEach((write, i) => write(q?.coverage.subarray(i * 2, i * 2 + 2), percent))
    $('touchActive').hidden = !q?.counts
    $('noEdgeGraph').hidden = !!q?.counts
    out($('noEdgeGraph'), !q ? '等待感觉采样' : '该个体仅记录触碰')
    if (q?.counts) counts.forEach((write, j) => write(String(q.counts[probes[j]])))
  }
  return true
}
