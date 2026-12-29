// Presentation only. The worker receives the release ID but none of the guide,
// past results or comparison choices.
import outcomes from '../../results/integrated/outcomes.json' with { type: 'json' }
const entries = new Map()
function add(keys, question, observe, criterion, compare, reference) {
  for (const k of keys.split(' ')) {
    if (entries.has(k)) throw Error('重复的场景说明 ' + k)
    entries.set(k, {
      question,
      observe,
      criterion,
      compare: compare.split(' ').filter((t) => t !== k),
      reference,
    })
  }
}
const mouth = '点「口器」看唇瓣及液面。暂停后在「事件」里找首次取液和吞咽，用左右键逐帧检查。'
const drink = '只看左栏累计饮水是否增加。足端触水、嘴碰水、液体暂存在口中都单独记录。'
const food = '只把进入消化道的量计入取食。沿滴边绕行、接触和取液各自记录，不能代替吞咽。'
add(
  'dropHalf dropFruit dropSmall',
  '绕着糖滴走时，果蝇真的吃到了吗？',
  mouth + ' 比较不同体积下接触和吞咽的先后。',
  food,
  'dropHalf dropSmall dropFruit dropFar',
)
add(
  'dropFar',
  '从远处出发，能找到糖滴并吃到吗？',
  '点「全景」看接近路线，再用「口器」看接触。与 1 µL 近处开场比较，起点和侧向偏移都不同。',
  food,
  'dropFruit dropHalf',
)
add(
  'dropSip dropTaste dropWater dropDry',
  '水滴大小会影响嘴能否够到水吗？',
  mouth + ' 比较同一位置、不同体积的水滴。',
  drink,
  'dropDry dropTaste dropSip dropWater',
)
const optic = '右栏看「复眼与起跳」。用 0.1× 或暂停逐帧看前 1 秒。LC4 和 LPLC2 反映视觉响应，GF 是巨纤维。'
const jump =
  '先比较视觉信号，再看中足跳肌脉冲、离地计数和高度。看到、蹬腿、持续飞行分开记录，不要求每次逃走。'
const balls = 'ball ballStill ballShield ballCross'
add(
  'ball',
  '箱外黑球迎面靠近，果蝇会察觉并起跳吗？',
  '球在透明箱外来回运动，碰不到果蝇。约 0.31 秒首次到达近端。初始全景可看轨道，点「跟随」看近处。' + optic,
  jump,
  balls + ' loomLeft',
)
add(
  'ballStill',
  '黑球固定时，视觉通路还会响应吗？',
  '这是靠近组的对照。球不动，但果蝇移动时视野仍会变。' + optic,
  jump,
  balls,
)
add(
  'ballShield',
  '隔板挡住黑球，会削弱逼近信号吗？',
  '球的轨迹与靠近组相同。隔板会挡视线，自身也会出现在视野里。' + optic,
  jump,
  balls,
)
add(
  'ballCross',
  '黑球从侧面掠过，与迎面靠近有何不同？',
  '球沿箱外横移，果蝇的初始位置和朝向也改变了。' + optic,
  jump,
  balls,
)
add(
  'landLight landShade landStop',
  '第二个圆盘靠近时，果蝇会伸腿并着陆吗？',
  '先看上方暗盘是否引起起飞。约第 1 秒水平圆盘开始明显变大。暂停后用左右键逐帧看「起跳与着陆」中的前足位置、伸展和 LPLC4 放电。圆盘始终在箱外。',
  '对比亮盘、暗盘和提前停住的亮盘。前足向前伸不代表已经落地，须看足端重新承重和飞行结束。蹬地只统计从地面得到冲量的步数。',
  'landLight landShade landStop loomFast',
  '只改变第二个圆盘的亮度或停止距离。亮盘实验观察到前足前伸，尚未观察到稳定着陆。',
)
const discs = 'loomFast loom loomLeft loomRight loomStill loomBack'
add(
  'loomFast',
  '同一个暗盘靠近得更快，果蝇会离地吗？',
  '暗盘半径和初始距离与正前方对照相同，靠近速度加倍。暂停后用左右键看最初半秒。右栏「六足与飞行」可看下行活动、翼拍和气动力。',
  '看视觉响应之后有没有展翅、离地和持续气动力。对比原速、静止与远离。同一只果蝇没有预设起飞时间。',
  discs,
)
add(
  'loom',
  '上方暗盘看起来越来越大，会引起逃逸吗？',
  '箱外暗盘沿视线靠近，模拟视野中快速扩大的暗影。' + optic,
  jump,
  discs,
)
for (const [k, side] of [
  ['loomLeft', '左'],
  ['loomRight', '右'],
])
  add(
    k,
    side + '前方的暗影逼近，左右眼响应一样吗？',
    '比较左右镜像开场。侧方暗盘的接近参数也与正前方不同。' + optic,
    jump,
    discs,
  )
add(
  'loomStill',
  '暗盘不靠近时，还会触发起跳吗？',
  '静止对照。暗盘位置固定，果蝇可以自行转头或离开。' + optic,
  jump,
  discs,
)
add(
  'loomBack',
  '暗盘远离时，响应与逼近时有何不同？',
  '暗影逐渐缩小，比较视觉对扩张与收缩的反应。' + optic,
  jump,
  discs,
)
const walls = 'screen screenMirror screenPair fruit'
const wallRead = '点「全景」看路径。右栏「感觉与运动」看视觉制动、LC16 和后退 MDN，再看左右转向。'
const wallRule = '看接触前有没有改变路线，再分别记录碰墙、绕过和吞咽。用同初态断路及复接验证视觉是否参与。'
add(
  'screen',
  '看见墙后会提前避让，随后吃到果汁吗？',
  wallRead,
  wallRule,
  walls,
  '6.5 秒内未碰墙，3.22 秒首次吞咽。关闭新增 LC16 支路后 0.85 秒碰墙，仍吃到果汁。',
)
add(
  'screenMirror',
  '把墙和食物镜像摆放，还会提前避让吗？',
  wallRead,
  wallRule,
  walls,
  '6.5 秒内未碰墙，2.78 秒首次吞咽。关闭新增 LC16 支路后 0.83 秒碰墙。',
)
add(
  'screenPair',
  '多一只同伴，绕墙和进食会如何改变？',
  wallRead + ' 下方切换雌雄个体。',
  wallRule + ' 分开统计每只的摄入。',
  walls,
  '前 6.5 秒均未摄入。30 秒内雄蝇吞食 113.36 nL，雌蝇为零。',
)
add(
  'fruit',
  '气味引导接近后，果蝇会停下进食吗？',
  '先全景，再选「口器」与「饮食与湿度」，看伸吻、吞咽和摄入后的变化。',
  '分别检查接近、实吞和储备变化。学习更新次数不能证明学会了方向。',
  'screen dropHalf pool',
  '30 秒累计吞食 176.77 nL。',
)
add(
  'pool',
  '口渴时，果蝇会喝水还是吃果汁？',
  '右栏选「饮食与湿度」。对照口中水量、咽部信号和左侧体水。',
  drink + ' 从食物摄入的水另算。',
  'thirstSolo dropSip fruit',
  '30 秒累计喝水 105.50 nL。',
)
add(
  'open openFed',
  '初始储能会影响起飞和落地后复飞吗？',
  '两组只改储能。选全景看 20 秒，在「事件」中回看起落。',
  '依次查确认离地、触地、再次离地。短跳、拍翅和飞行分开计。',
  'open openFed unfold',
)
add(
  'unfold',
  '刚羽化的翅膀能否支持离地？',
  '与低储能开阔地比较，观察日龄、相对翅长和起飞。',
  '记录实际离地与持续飞行。翅膀展开不等于必然马上起飞。',
  'open openFed',
)
for (const [k, state] of [
  ['orchard', '正常储备'],
  ['hungry', '低储能'],
  ['thirst', '低体水'],
]) {
  for (const solo of [true, false])
    add(
      k + (solo ? 'Solo' : ''),
      state + '下，' + (solo ? '独处时先去哪里？' : '觅食、饮水与接近同伴如何竞争？'),
      '选全景看最先接近的物体，切回跟随比较激素、实际摄入' + (solo ? '。' : '和振翅。切换个体时分别计量。'),
      '记录首次吞食、吞水与离地时刻。没有做出选择也保留。成对比较时只改变一个条件。',
      [
        k + (solo ? '' : 'Solo'),
        ...['orchard', 'hungry', 'thirst'].filter((z) => z !== k).map((z) => z + (solo ? 'Solo' : '')),
      ].join(' '),
    )
}
for (const [k, sex] of [
  ['youngM', '雄'],
  ['youngF', '雌'],
])
  add(
    k,
    '刚羽化 4 小时的' + sex + '蝇会怎样回应同伴？',
    '与普通果园比较，切到幼龄个体，观察日龄、成熟信号与社交反应。',
    '分开记录成熟状态、鸣唱、接受和接合。短时无动作不能证明性成熟机制。',
    'orchard youngM youngF',
  )
add(
  'court',
  '雌雄相遇后，会出现追逐或求偶吗？',
  '在「嗅觉与求偶」中看活动，切换个体，观察靠近、单翼动作和身体接触。',
  '接近、鸣唱、接合和精子转移分别计量。单次振翅不能算交配。',
  'orchard scentMF',
  '本次前 10 秒未记录到鸣唱或接合。',
)
add(
  'rivals familiar',
  '两只雄蝇在同一块食物旁会怎样互动？',
  '切换个体，观察接触、相对距离、展翅与取食。「暴露史未接入」保留作说明，长期适应尚未建模。',
  '分别观察摄入与接触，不能从振翅推断扑击。当前未验证主动攻击。',
  'rivals familiar trio',
)
add(
  'trio',
  '两雄一雌同场，谁先接触或取得资源？',
  '全景查看相对位置，再切换个体看感官信号。',
  '分别记录接触、资源摄入和求偶。相邻不等于争斗。',
  'rivals orchard contactA',
)
const trio = 'contactA contactB contactC contactD'
for (const [j, k] of trio.split(' ').entries())
  add(
    k,
    '三蝇起点 ' + k.slice(-1) + '，翅缘和足端何时接触同伴？',
    '两只雄蝇初距 ' + [3.25, 4.15, 4.65, 5.35][j] + ' mm。四组朝向和种子也不同。右栏看「翅缘与触角叶」。',
    '看接触位置、受器和中继响应的先后。无接触也记录，不比较胜负。',
    trio,
  )
for (const k of ['scentMM', 'scentBare', 'scentMF', 'scentAdded']) {
  const male = ['scentMM', 'scentBare'].includes(k)
  add(
    k,
    '改变' + (male ? '雄蝇' : '雌蝇') + '体表 cVA 后，嗅觉信号会变化吗？',
    'cVA 是同伴的化学信号。选第一只雄蝇，看左侧触角输入及右侧「嗅觉与求偶」。',
    '比较受器和投射神经元，再记录行为。信号差异不代表求偶或攻击已发生。',
    male ? 'scentMM scentBare' : 'scentMF scentAdded',
  )
}
add(
  'lay',
  '已有受精卵的雌蝇能否把卵产下？',
  '观察腹端与基质接触、左侧产卵数和新出现的卵。',
  '看卵是否离开母体。初始已经交配，不能用此场验收从求偶到受精。',
  'nursery brood',
  '本次 9.57 秒落下一枚受精卵。分养后的子代已羽化。',
)
for (const k of ['nursery', 'deposited', 'orchardEgg', 'founders', 'brood'])
  add(
    k,
    k === 'brood'
      ? '发育后期的个体何时羽化并开始活动？'
      : k === 'nursery'
        ? '从卵开始，有多少个体能进入下一阶段？'
        : '先前果园产下的受精卵，分养后能羽化吗？',
    '无成虫时自动快进。观察阶段变化和事件，首只成虫出现后恢复 10 毫秒步长。',
    '按阶段记录存活、终止、羽化和新生个体启动。发育时长和存活用分布模拟。',
    'nursery brood deposited orchardEgg founders',
    '记录至少一只成虫羽化，随后核对了 100 个成虫步。未测这一批的完整寿命。',
  )
Object.assign(entries.get('thirstSolo'), {
  question: '低体水时，能否离开果汁盘、找到水并喝下？',
  observe:
    '点「全景」看蓝色水盘与两处果汁盘。右栏选「饮食与湿度」，分别看脚、唇瓣和咽部。附近指体心投影距盘边不超过 3 mm 或在盘内，且高度低于 1 mm。',
  criterion:
    '分开检查是否足触水、唇触水、真正吞水和体水回升。停在果汁旁不算饮水。看左栏取食量判断有没有从果汁补水。',
})
add(
  'dustHead dustBack dustMixed',
  '灰尘落到不同部位，果蝇会用哪几条腿清洁？',
  '第 0.5 秒落尘。放大果蝇，在右栏「清洁与姿态」对照灰尘余量、前后腿动作和 BRK 活动。可暂停后按左右键逐帧看。',
  '腿动不一定能擦掉灰尘。看对应部位的余量是否下降，并观察支撑腿停稳和恢复行走的时间。',
  'dustHead dustBack dustMixed openFed',
  '三组共用饱足开阔地初态。负荷和动作幅度均为归一化模型值，灰尘只会在擦拭接触时减少。',
)
const matched='life lifeNoFood lifeNoWater lifeSweet lifeShared'
const how='同一初态，24 °C、相对湿度 42%。观察食盘或水盘的实际接触。点「口器」放大，暂停后用左右键逐帧查看。'
const balance='比较左栏的能量、体水和累计吞入。右栏「停步与取食」区分待吸收水与实际吸收。靠近食盘不计摄入。'
const setting='与长程试验共用开场布局。10 分钟有落尘，2 小时有投影刺激，9 小时移动水盘。无预设动作。'
add('life','它会去哪里，何时第一次靠自己补给？',how,balance,matched,setting)
add('lifeNoFood','只有水时，它能不能补水？',how,'观察纯水吞入和吸收。水不能补充消耗的能量。',matched,setting)
add('lifeNoWater','没有纯水盘，吃东西能补水吗？',how,'纯水吞入应保持为零。看食物吞入以后待吸收水、已吸收水和体水是否变化。',matched,setting)
add('lifeSweet','只有甜味，能量会恢复吗？',how,'甜液保留水分和甜味，去除热量和蛋白。比较吞入、吸收和能量的变化。',matched,setting)
add('lifeShared','两只同用一片场地时，谁先找到补给？',how,'切换个体，分别核对各自的食物与纯水吞入量。同伴接触不产生食物。',matched,setting)
export const guides = entries

const prior = {
  open: '20 秒内，0.65 秒确认离地，10.53 秒落地，18.49 秒再次离地。',
  openFed: '20 秒内未离地。对照开阔地发生了一次复飞。',
  thirst: '前 20 秒有振翅活动，两只都没喝到水。',
  rivals: '前 10 秒有振翅，未记录到吞食或饮水。',
}
export function reference(key, record) {
  if (outcomes[key]) return outcomes[key]
  if (!record)
    return guides.get(key).reference ?? prior[key] ?? '仅做过开场和短时运行检查。这项行为尚未单独验收。'
  if (key.startsWith('drop')) {
    const touch = record.lip ? '第 ' + (record.lip / 1000).toFixed(2) + ' 秒触唇' : '没有触唇'
    const sip = record.sip ? '第 ' + (record.sip / 1000).toFixed(2) + ' 秒首次吞咽' : '没有吞咽'
    return (
      '20 秒内，' +
      touch +
      '，' +
      sip +
      '。实吞 ' +
      record.amount.toFixed(3) +
      ' nL。围绕滴中心净转 ' +
      Math.abs(record.orbit).toFixed(2) +
      ' 圈。' +
      (record.off != null ? '仅关掉气味释放，同一初态净转 ' + Math.abs(record.off).toFixed(2) + ' 圈。' : '')
    )
  }
  return (
    '前 1 秒，LC4 峰值 ' +
    record.lc4.toFixed(3) +
    '，LPLC2 峰值 ' +
    record.lplc.toFixed(3) +
    '，跳肌脉冲 ' +
    record.spikes +
    ' 次，确认离地 ' +
    record.air +
    ' 次。' +
    (record.air ? '首次确认离地在 ' + record.flight + ' ms。' : '有视觉活动也可能不跳。')
  )
}
export function installGuide(presets, pause) {
  const $ = (id) => document.getElementById(id)
  const names = new Map(
    presets.map(([k, title]) => [
      k,
      k === 'deposited' ? '留存受精卵 · 分养' : title.replace('外轨球', '箱外黑球'),
    ]),
  )
  const panel = $('sceneGuide')
  const compare = $('guideCompare')
  const initial = $('scene')
  const strip = $('guideBar')
  strip.hidden = false
  function show() {
    pause()
    panel.showModal()
    panel.scrollTop = 0
  }
  $('guideOpen').onclick = show
  $('guideClose').onclick = () => panel.close()
  const reset = () => {
    const key = initial.value,
      q = guides.get(key)
    $('guideQuestion').textContent = q.question
    $('guideTitle').textContent = names.get(key)
    $('guideAim').textContent = q.question
    $('guideRead').textContent = q.observe
    $('guideRule').textContent = q.criterion
    $('guidePrior').previousElementSibling.textContent=key.startsWith('life')?'场景条件':'已有记录'
    const historical=outcomes[key]||window.assets.guide[key]||prior[key]
    $('guidePrior').textContent = (historical?'往期版本记录 · ':'')+reference(key, window.assets.guide[key])
    $('guideLive').textContent = '正在读取初态'
    compare.replaceChildren(
      ...q.compare.map((k) => {
        const button = document.createElement('button')
        button.textContent = names.get(k)
        button.onclick = () => {
          panel.close()
          initial.value = k
          initial.dispatchEvent(new Event('change'))
        }
        return button
      }),
    )
  }
  const update = (frame, a) => {
    const key = initial.value
    let s
    if (!a) s = '发育中 · 当前无成虫'
    else if (frame.rails.length || frame.disks.length)
      s = '跳肌 ' + (a.optic?.spikes ?? 0) + ' 次' + (a.airCells?' · 蹬地 '+a.airCells[15]+' 次':'') + ' · 离地 ' + a.air + ' 次'
    else if (key.startsWith('life')) {
      s = '吞食 '+a.food.toFixed(2)+' nL · 纯水 '+a.water.toFixed(2)+' nL · 已吸收水 '+(a.oralCells?.[15]??0).toFixed(2)+' nL'
    } else if (key.endsWith('Solo')) {
      const p = a.pose
      const cup = frame.food.find(
        (f) => f.stock > 0 && p.z < 1 && Math.hypot(f.x - p.x, f.y - p.y) <= f.r + 3,
      )
      const where = a.feedback?.lips?.some(Boolean)
        ? '唇瓣触水'
        : a.feedback?.foot
          ? '足端触水'
          : cup
            ? cup.pure
              ? '水盘附近'
              : '果汁盘附近'
            : '离开盘区'
      s = where + ' · 吞食 ' + a.food.toFixed(2) + ' · 吞水 ' + a.water.toFixed(2) + ' nL'
    } else if (key.startsWith('drop') || key === 'pool' || key === 'fruit' || key.startsWith('screen')) {
      const fluid = frame.food[0]?.pure
      const n = fluid ? a.water : a.food
      s = (fluid ? '实吞水 ' : '实吞食物 ') + n.toFixed(3) + ' nL'
    } else if (key.startsWith('dust') && a.maintenance) {
      const m = a.maintenance
      s = '余量 · 头部 ' + m[0].toFixed(2) + ' · 左背 ' + m[1].toFixed(2) + ' · 右背 ' + m[2].toFixed(2)
    } else if (key === 'lay') s = '已产卵 ' + a.laid + ' 枚'
    else if (key.startsWith('open') || key === 'unfold') s = '离地 ' + a.air + ' 次'
    else s = '查看本次事件与个体读数'
    if ($('guideLive').textContent !== s) $('guideLive').textContent = s
  }
  return { reset, update }
}
