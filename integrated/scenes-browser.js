async (page) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 120))
  })
  await page.setViewportSize({ width: 1024, height: 720 })
  const ready = () =>
    page.waitForFunction(
      () =>
        !document.querySelector('#start').disabled &&
        document.querySelector('#state').textContent === '待启动' &&
        +document.querySelector('#position').value === 0,
      null,
      { timeout: 120000 },
    )
  await ready()
  const options = await page.locator('#scene option').evaluateAll((os) => os.map((o) => o.value))
  const evidence = []
  if (new Set(options).size !== 51) throw Error('expected 51 options')
  for (const key of options) {
    await page.selectOption('#scene', key)
    await ready()
    const ok = await page.evaluate(() => {
      const q = (id) => document.getElementById(id)
      return (
        q('guideOpen').clientWidth > 0 &&
        !q('guidePrior').textContent.includes('仅做过开场') &&
        (q('scene').value !== 'thirstSolo' ||
          (q('guidePrior').textContent.includes('51.44') && q('guideLive').textContent.includes('吞水'))) &&
        ['guideQuestion', 'guideRead', 'guideRule', 'guidePrior'].every((k) => q(k).textContent.length > 0) &&
        q('guideTitle').textContent === q('scene').selectedOptions[0].textContent &&
        q('guideCompare').childElementCount > 0
      )
    })
    if (!ok) throw Error('missing guide ' + key)
    await page.locator('#start').click()
    await page.waitForFunction(() => +document.querySelector('#position').value > 0, null, { timeout: 16000 })
    if ((await page.locator('#start').textContent()) === '暂停') await page.locator('#start').click()
    await page.waitForFunction(
      () => ['已结束', '已暂停'].includes(document.querySelector('#state').textContent),
      null,
      { timeout: 15000 },
    )
    const record = await page.evaluate(() => {
      const $ = (s) => document.getElementById(s)
      return [
        $('scene').value,
        +$('position').value,
        $('time').textContent,
        $('state').textContent,
        $('fly').options.length,
      ]
    })
    if (record[0] !== key || !record[1]) throw Error(JSON.stringify(record))
    evidence.push(record)
  }
  return { n: evidence.length, errors, evidence }
}
