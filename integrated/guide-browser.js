async (page) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const ready = (key) =>
    page.waitForFunction(
      (k) =>
        document.getElementById('scene').value === k &&
        !document.getElementById('start').disabled &&
        document.getElementById('state').textContent === '待启动',
      key,
      { timeout: 90000 },
    )
  const assert = (q, why) => {
    if (!q) throw Error(why)
  }
  await ready('screen')
  await page.setViewportSize({ width: 1130, height: 800 })
  await page.selectOption('#scene', 'ball')
  await ready('ball')
  assert((await page.innerText('#overview')) === '跟随', 'rail not in view')
  await page.screenshot({ path: 'ball.png' })
  await page.click('#start')
  await page.waitForFunction(() => Number(document.getElementById('position').value) > 30)
  await page.click('#guideOpen')
  await page.waitForFunction(() => document.getElementById('state').textContent === '已暂停')
  const pos = await page.locator('#position').inputValue()
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(200)
  assert((await page.locator('#position').inputValue()) === pos, 'guide advanced clock')
  const ball = await page.innerText('#sceneGuide')
  assert(ball.includes('0.31') && ball.includes('跳肌脉冲 0 次'), 'ball reference')
  await page.screenshot({ path: 'ballGuide.png' })
  await page.getByRole('button', { name: '箱外黑球 · 静止' }).click()
  await ready('ballStill')
  await page.selectOption('#scene', 'dropHalf')
  await ready('dropHalf')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#guideOpen')
  const sugar = await page.innerText('#sceneGuide')
  assert(sugar.includes('5.30 圈') && sugar.includes('5.733 nL'), 'sugar reference')
  assert(
    await page.locator('#sceneGuide').evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    'modal overflow',
  )
  await page.screenshot({ path: 'sugarGuide.png' })
  await page.click('#guideClose')
  await page.screenshot({ path: 'sugarPhone.png' })
  await page.setViewportSize({ width: 1130, height: 800 })
  await page.click('#start')
  await page.waitForFunction(() => parseFloat(document.querySelector('#ate').innerText) > 0)
  await page.click('#start')
  await page.waitForFunction(() => document.getElementById('state').textContent === '已暂停')
  const live = await page.innerText('#guideLive')
  assert(live.includes('实吞食物') && !live.includes('0.000 nL'), 'live readout')
  assert(!errors.length, JSON.stringify(errors))
  return { ball, sugar, live, errors }
}
