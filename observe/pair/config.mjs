export const cases = {
  encounter: { name: '自由相遇', seed: 84971 },
  heldA: { name: '留出双体', seed: 52249, held: true },
  probe: { name: '留出双体 · 触压反馈', seed: 52249, held: true, probe: true },
  altered: { name: '已接收性肽', seed: 84971 },
  different: { name: '另一种初姿', seed: 4119 },
  laying: { name: '选址 · 已储精', seed: 53417, single: true, mated: true },
  virgin: { name: '选址 · 未交配', seed: 53417, single: true },
  probeLaying: { name: '储精 · 触压反馈', seed: 53417, single: true, mated: true, probe: true },
  probeVirgin: { name: '未配 · 触压反馈', seed: 53417, single: true, probe: true },
}
export const blocks = {
  intact: '完整输入',
  track: '视觉追踪',
  P1: 'P1 求偶驱动',
  song: '鸣唱通路',
  hearing: '听觉',
  vpoDN: '开板输出',
  aSP22: 'aSP22 下行',
  genitalPiezo: 'Piezo 压力',
  vCrz: '腹部 Crz',
  CDN: 'CDN 终止信号',
  Gad1: '局部抑制',
  tonicGlu: '维持闭合兴奋',
  original: '旧接合模型',
  SPR: '性肽受体',
  oviDN: 'oviDN 下行',
  premotorBridge: '子宫前运动投射',
  CMU: 'CMU 收缩',
  ATB: '腹末刚毛',
  ANXXX254: 'ANXXX254 上行',
  rhythm: '掘入节律',
  separate: '240 秒机械中断',
  mid: '500 秒机械中断',
}

export const shearAt = { separate: 240, mid: 500 }
export function permitted(name, arm) {
  if (!Object.hasOwn(cases, name) || !Object.hasOwn(blocks, arm)) return false
  const cfg = cases[name]
  if (arm in shearAt) return !!cfg.held
  if (arm === 'ANXXX254' || arm === 'rhythm') return !!cfg.probe
  if (cfg.single) return ['intact', 'SPR', 'oviDN', 'premotorBridge', 'CMU', 'ATB'].includes(arm)
  return true
}
