async (page) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 1150, height: 780 })
  await page.waitForFunction(() => !document.querySelector('#start').disabled)
  await page.selectOption('#scene', 'thirstSolo')
  await page.waitForFunction(
    () =>
      document.querySelector('#state').textContent === '待启动' && !document.querySelector('#start').disabled,
  )
  await page.click('#guideOpen')
  const report = await page.innerText('#sceneGuide')
  if (!report.includes('51.44') || !report.includes('未完成寻水') || !report.includes('59.00%'))
    throw Error(report)
  await page.screenshot({ path: 'solo.png' })
  await page.click('#guideClose')
  await page.click('#start')
  await page.waitForFunction(
    () => document.querySelector('#guideLive').textContent.includes('果汁盘附近'),
    null,
    { timeout: 90000 },
  )
  await page.click('#start')
  await page.waitForFunction(() => document.querySelector('#state').textContent === '已暂停')
  const live = await page.innerText('#guideLive')
  if (!live.includes('吞水 0.00') || !live.includes('吞食 0.00')) throw Error(live)
  await page.screenshot({ path: 'near.png' })
  if (errors.length) throw Error(errors.join())
  return { report, live }
}
