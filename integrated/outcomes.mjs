// Turn measured endpoints into text for the UI, never the simulation.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const base = new URL('../results/integrated/', import.meta.url)
const read = (k) => JSON.parse(fs.readFileSync(new URL(k + '.json', base)))
const out = {}
const solo = read('solo-default'),
  rep = read('solo-replicate')
const seeds = [solo.find((q) => q.key === 'thirstSolo'), ...rep]
const drunk = seeds.filter((q) => q.seconds.at(-1).water > 0).length
assert.equal(seeds.length, 4)
for (const q of solo) {
  const end = q.seconds.at(-1)
  const i = q.sites[0].nearMs > q.sites[1].nearMs ? 0 : 1
  const cup = q.sites[i]
  let line =
    '60 秒内在' +
    (cup.x < 0 ? '左' : '右') +
    '侧果汁盘附近停留 ' +
    (cup.nearMs / 1000).toFixed(2) +
    ' 秒，吞食 ' +
    end.food.toFixed(2) +
    ' nL，独立饮水 ' +
    end.water.toFixed(2) +
    ' nL。'
  if (q.key === 'thirstSolo') {
    line +=
      '体水从 ' +
      (100 * q.start).toFixed(2) +
      '% 变为 ' +
      (100 * end.bodyWater).toFixed(2) +
      '%。' +
      (end.water ? '本次喝到水。' : '本次未完成寻水与饮水。') +
      '相同布局的四个种子中 ' +
      drunk +
      ' 个喝到水。'
  } else if (end.food > 0) line += '其中食物带入 ' + end.foodWater.toFixed(2) + ' nL 水。'
  out[q.key] = line
}
const when = (ms) => (ms == null ? '未见' : (ms / 1000).toFixed(2) + ' 秒')
for (const exp of ['interaction', 'contact'])
  for (const q of read(exp)) {
    const a = q.rows[0],
      prefix = '前 ' + q.n / 100 + ' 秒，'
    let text
    if (q.key === 'open' || q.key === 'rivals') continue
    if (q.key === 'unfold')
      text =
        '翅长从成熟参考值的 ' +
        (100 * a.initialWing).toFixed(1) +
        '% 变到 ' +
        (100 * a.wingRatio).toFixed(1) +
        '%，确认离地 ' +
        a.air +
        ' 次，承重后复飞 ' +
        a.repeat +
        ' 次。'
    else if (q.key.startsWith('scent'))
      text =
        '首只雄蝇的 DA1 嗅觉受器共放电 ' +
        a.da1 +
        ' 次，DA1 投射神经元 ' +
        a.pn +
        ' 次，pC1 群 ' +
        a.pc1 +
        ' 次。只检验信号传播。'
    else if (q.key.startsWith('contact'))
      text =
        '首只雄蝇首次翅缘接触为 ' +
        when(a.first.wing) +
        '，首次足端接触为 ' +
        when(a.first.foot) +
        '。' +
        q.rows.filter((v) => v.wingContacts || v.feet).length +
        ' 只记录到至少一种接触。'
    else {
      text =
        q.rows
          .map(
            (r, i) =>
              (r.sex === 'M' ? '雄' : '雌') +
              (i + 1) +
              ' 振翅 ' +
              (r.song / 100).toFixed(2) +
              ' 秒、摄入 ' +
              (r.food + r.water).toFixed(2) +
              ' nL',
          )
          .join('；') + '。'
      text += '只计模型振翅信号，未据此判定交配或打斗。'
    }
    out[q.key] = prefix + text.replaceAll('为未见', '未见')
  }
assert.equal(Object.keys(out).length, 18)
const dest = new URL('outcomes.json', base)
if (process.argv.includes('--check')) assert.deepEqual(out, read('outcomes'))
else fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
