// The UI never drives the physical trial. Signals and joint coordinates are
// sampled from paired CPU experiments with the same state before the pulse.
const $ = (id) => document.getElementById(id)
const entries = [
  ['roll', '横滚', '完整回路', '对照平衡棒与翼根反馈。'],
  ['roll-haltere', '横滚', '切断平衡棒', '保留平衡棒摆动，切断它向快速平衡回路传入的旋转信号。'],
  ['roll-wingCS', '横滚', '切断翼根', '去掉对翼拍造成的胸部振动的补偿。'],
  ['roll-slow', '横滚', '延迟 8 ms', '快速通路增加 8 毫秒延迟，约两次翼拍。'],
  ['roll-large', '强横滚', '完整回路', '冲击来自另一侧。留意较高一侧翅膀的幅度和翼面角度。'],
  ['roll-noFeather', '强横滚', '取消翼面调节', '保留两翼行程差，取消 i1、i2、b3 对翼面角度的调制。'],
  ['pitch', '抬头', '完整回路', '两翼一起改变向前拍动的范围。'],
  ['pitch-haltere', '抬头', '切断平衡棒', '切断快速旋转反馈，仍有头部视觉输入。'],
  ['pitch-b1', '抬头', '切断 b1', '移除 b1 的局部反射输出，主要影响积累的偏差。'],
  ['pitch-b2', '抬头', '切断 b2', '移除 b2 的局部反射输出，主要影响快速反应。'],
  ['pitch-dive', '低头', '完整回路', '方向与抬头试验相反。'],
]
export const rightingCases = entries.map(([key, axis, mode, detail]) => [key, axis + ' · ' + mode, detail])
export const timelineMs = (clip) => clip.result.pulseMs - clip.startMs
const deg = 180 / Math.PI
const metric = (v) => Number(v.toFixed(2)) + ' ms'
const keys = new Map(entries.map(([key, axis, label]) => [key, { axis, label }]))
const colors = ['#116d5c', '#a64f2b']

export function setupBalance(clip, key, choose, seek) {
  const q = clip.result
  const axis = q.custom ? (q.axis === 'pitch' ? '俯仰' : '横滚') : keys.get(key).axis
  const options = q.custom ? [] : entries.filter(([, a]) => a === axis)
  $('shortcuts').hidden = options.length < 2
  $('shortcuts').replaceChildren()
  const intro = document.createElement('span')
  intro.textContent = '同一冲击'
  $('shortcuts').append(intro)
  for (const [next, , label] of options) {
    const button = document.createElement('button')
    button.textContent = label
    button.setAttribute('aria-pressed', String(next === key))
    button.onclick = () => {
      if (next !== key) choose(next)
    }
    $('shortcuts').append(button)
  }
  const index = Object.fromEntries(clip.columns.map((name, i) => [name, i]))
  clip.index = index
  clip.axis = axis
  const roll = q.axis === 'roll'
  clip.rate = roll ? index.bankRate : index.pitchRate
  const origin = timelineMs(clip)
  const to = (t) => seek(Math.round((origin + t) / (1000 * clip.dt)))
  $('pulse').onclick = () => to(0)
  const window = clip.signals.filter((s) => s[index.t_ms] >= q.pulseMs && s[index.t_ms] < q.pulseMs + 60)
  const peak = window.reduce((a, s) => (s[index.rawError] > a[index.rawError] ? s : a))
  $('peak').onclick = () => to(peak[index.t_ms] - q.pulseMs)
  $('settle').disabled = !q.recovered
  $('settle').onclick = () => to(q.settleMs)
  $('save').onclick = () => {
    const link = document.createElement('a')
    const csv = [clip.columns.join(','), ...clip.signals.map((s) => s.join(','))].join('\n') + '\n'
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'fruitfly-' + key + '-' + q.seed + '.csv'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const detail = q.custom
    ? '本机计算 · MuJoCo ' +
      q.engine +
      ' · 种子 ' +
      q.seed +
      ' · ' +
      $('lesion').selectedOptions[0].textContent +
      '。'
    : entries.find(([k]) => k === key)[3]
  const outcome =
    q.peakDeg <= 3 && !q.contacts && q.minUp > 0
      ? '未超出 3° 的回正判据。'
      : q.recovered
        ? '在 ' + metric(q.settleMs) + ' 后稳定。'
        : q.minUp <= 0
          ? '身体曾翻转，未通过稳定标准。'
          : q.contacts
            ? '身体触地，未通过稳定标准。'
            : '观察窗内未稳定。'
  $('description').textContent =
    detail +
    ' 受到 ' +
    q.torqueNnm +
    ' nN·m 的力矩，持续 ' +
    q.durationMs +
    ' ms。前 60 ms 最大瞬时偏离 ' +
    peak[index.rawError].toFixed(1) +
    '°，' +
    outcome
  $('sampling').textContent =
    '冲击开始为 0 ms，色带表示施力时段。姿态每 ' +
    clip.dt * 1000 +
    ' ms 一帧，信号每 0.25 ms 记录。偏离角与无冲击试次比较，回正时间按一拍左右的平均偏离角计算。两条曲线各自缩放。'
  const names = ['瞬时偏离角', '感知转速绝对值']
  const curves = [index.rawError, clip.rate].map((c, i) => [
    c,
    colors[i],
    Math.max(0.01, ...clip.signals.map((s) => Math.abs(s[c]))),
  ])
  $('legend').innerHTML = names
    .map((n, i) => '<span style="color:' + colors[i] + '">━ ' + n + '</span>')
    .join('　')
  return { curves, labels: ['瞬时偏离', '感知转速', roll ? '左右翼幅修正差' : '行程偏移', '回正时间'] }
}

export function readings(clip, ms, macro) {
  const q = clip.result
  const rel = Math.round((ms - timelineMs(clip)) * 4) / 4,
    roll = q.axis === 'roll',
    k = clip.index
  const s = clip.signals[Math.min(clip.signals.length - 1, Math.round(ms / (1000 * clip.signalDt)))]
  const impulse = rel >= 0 && rel < q.durationMs
  const status =
    rel < 0
      ? '冲击前'
      : impulse
        ? '外力作用'
        : q.recovered && rel >= q.settleMs
          ? '已回正'
          : rel > 140 && !q.recovered && q.peakDeg > 3
            ? '未稳定'
            : '冲击后'
  $('stamp').textContent = (rel > 0 ? '+' : '') + rel.toFixed(clip.result.custom ? 2 : 1) + ' ms'
  $('stimulus').classList.toggle('pulse', impulse)
  $('stimulus').textContent = clip.axis + ' · ' + status
  const action = roll
    ? ((s[k.leftAmplitude] - s[k.rightAmplitude]) * 100).toFixed(1) + '%'
    : (deg * s[k.anteriorOffset]).toFixed(1) + '°'
  return macro
    ? [
        [
          (deg * s[k.leftHaltere]).toFixed(1) + '°',
          (deg * s[k.rightHaltere]).toFixed(1) + '°',
          s[k.leftBend].toFixed(2),
          s[k.rightBend].toFixed(2),
        ],
        ['左平衡棒', '右平衡棒', '左弯曲信号', '右弯曲信号'],
      ]
    : [
        [
          s[k.rawError].toFixed(1) + '°',
          (Math.round((s[clip.rate] * deg) / 10) / 100).toFixed(2) + '°/ms',
          action,
          q.recovered
            ? metric(q.settleMs)
            : q.peakDeg <= 3 && !q.contacts && q.minUp > 0
              ? '范围内'
              : '未稳定',
        ],
        null,
      ]
}
