import { Arousal } from '../physiology/arousal.mjs'
import { daytime, SleepCircuit } from '../physiology/sleep.mjs'
import { writeFile } from 'node:fs/promises'
const { min, max } = Math
const rows = []
const sample = (seed, sex, cut, dry) => {
  const stage = new SleepCircuit(),
    arousal = new Arousal(seed, sex),
    lesion = { [cut]: true }
  let reawaken = 0,
    total = 0,
    last = 0,
    awake = 0,
    short = 0
  const bouts = [],
    wt = []
  for (let i = 1; i <= 3600 * 24 * 2; i++) {
    const light = daytime(i)
    const drive = arousal.step(1, light, lesion)
    const wake = stage.step(
      1,
      { light, monoamine: drive, thirst: dry ? 1 : 0, hunger: dry ? 0.65 : 0 },
      lesion,
    )
    if (i <= 86400) continue
    if (wake < 0.05) {
      total++
      last++
    } else if (last) {
      if (last >= 300) bouts.push(last)
      else short++
      last = 0
    }
    if (wake > 0.8) {
      if (!awake) reawaken++
      awake++
    } else if (awake) {
      wt.push(awake)
      awake = 0
    }
  }
  return {
    cut,
    dry,
    seed,
    sex,
    pulses: arousal.pulses,
    sleepH: total / 3600,
    reawaken,
    short,
    maximum: max(last, ...bouts, 0),
    bouts,
    wt,
  }
}
for (const sex of ['M', 'F'])
  for (const cut of ['intact', 'Dop1R2'])
    for (const dry of [false, true]) {
      const set = []
      for (let i = 0; i < 4; i++) set.push(sample((26777 + i * 37721) >>> 0, sex, cut, dry))
      const avg = (k) => set.reduce((s, x) => s + x[k], 0) / set.length
      console.log(sex, cut, dry, ...['sleepH', 'pulses', 'reawaken', 'maximum'].map((k) => avg(k).toFixed(2)))
      rows.push(...set)
    }
await writeFile(new URL('../results/life/renewal.json', import.meta.url), JSON.stringify({ rows }) + '\n')
