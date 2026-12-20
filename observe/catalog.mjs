export function box(x, cy, half, height) {
  return { left: x - 1.5, right: x + 1.5, bottom: cy - half, top: cy + half, height }
}
export const scenes = [
  { name: '视觉暗点', lure: [18, -6] },
  { name: '单侧果香', food: [[23, 6]] },
  {
    name: '双侧果香',
    food: [
      [18, 17],
      [18, -17],
    ],
  },
  { name: '同伴相遇', peer: true },
  { name: '空白对照' },
  {
    name: '同伴与食源',
    peer: true,
    food: [
      [0, 4],
      [31, -13],
    ],
  },
  { name: '矮墙后水果', food: [[23, 6]], walls: [box(0, 0, 10, 2.5)] },
  { name: '高墙后水果', food: [[23, 6]], walls: [box(0, 0, 10, 10)] },
  { name: '双墙后水果', food: [[23, 6]], walls: [box(-1, -5, 11, 3), box(10, 8, 11, 5)] },
  { name: '矮墙无感知', food: [[23, 6]], walls: [box(0, 0, 10, 2.5)], variant: 'passive' },
  { name: '矮墙仅触觉', food: [[23, 6]], walls: [box(0, 0, 10, 2.5)], variant: 'touch' },
  { name: '移动暗点', lure: [18, 0], moving: true },
  { name: '无热量甜味', food: [[23, 6, 3.4, 0, 0]] },
  { name: '逆风循香', food: [[23, 4]], wind: -10 },
  {
    name: '双味学习',
    food: [
      [14, 12],
      [14, -12],
    ],
    memory: true,
  },
  { name: '逼近阴影', physicalOnly:true,shadow:{x:-7,y:0,time:.55} },
  { name: '温度梯度', physicalOnly:true,climate:{temperature:26,gradient:14} },
  { name: '风中飞行', physicalOnly:true,shadow:{x:-7,y:0,time:.55},climate:{windX:-28,gust:64} },
  { name: '自由活动',physicalOnly:true,climate:{windX:-6,gust:12} },
  { name: '头部落尘',physicalOnly:true,debris:.96 },
  { name: '缺水 · 近水源', physicalOnly:true, water:[[-11,0]], initialWater:.64 },
  { name: '水足 · 同一水源', physicalOnly:true, water:[[-11,0]], initialWater:.94 },
  { name: '缺水 · 远水源', physicalOnly:true, water:[[0,0]], initialWater:.64 },
  { name: '水与果实', physicalOnly:true, food:[[0,9]], water:[[0,-9]], initialWater:.64 },
  { name: '水与醋香果实', physicalOnly:true, food:[[-2,6]], water:[[-2,-6]], initialWater:.64, vinegar:true },
  { name: '夜间唤醒', physicalOnly:true, clock:{zeitgeber:18,preDays:3} },
  { name: '头部与胸部落尘', physicalOnly:true, regional:{head:.95,back:[.95,.95]} },
  { name: '左胸落尘', physicalOnly:true, regional:{head:0,back:[.95,0]} },
  { name: '右胸落尘', physicalOnly:true, regional:{head:0,back:[0,.95]} },
  { name: '清晨对照', physicalOnly:true, clock:{zeitgeber:2,preDays:3} },
]
