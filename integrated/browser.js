;async (page) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 120))
  })
  const ready = () =>
    page.waitForFunction(
      () =>
        !document.querySelector('#start').disabled &&
        document.querySelector('#state').textContent === '待启动',
      null,
      { timeout: 120000 },
    )
  const go = async (key) => {
    await page.selectOption('#scene', key)
    await ready()
  }
  const play = async (frames) => {
    await page.click('#start')
    await page.waitForFunction((n) => +document.querySelector('#position').value >= n, frames, {
      timeout: 130000,
    })
    await page.click('#start')
    await page.waitForFunction(() => document.querySelector('#state').textContent === '已暂停')
  }
  const read = () =>
    page.evaluate(() => {
      const q = (id) => document.getElementById(id)
      return {
        pos: +q('position').value,
        scene: q('scene').value,
        food: q('ate').textContent,
        water: q('drank').textContent,
        activity: q('circuit').innerText,
        phys: q('phys').innerText,
        overflow: q('neural').scrollWidth - q('neural').clientWidth,
      }
    })
  const verify = (ok, q) => {
    if (!ok) throw Error(JSON.stringify(q))
  }
  await page.setViewportSize({ width: 1120, height: 800 })
  await ready()
  const initial = await read()
  verify(
    initial.scene === 'screen' &&
      initial.activity.includes('后退 MDN') &&
      initial.phys.includes('酪胺') &&
      initial.overflow < 2,
    initial,
  )
  verify((await page.locator('#scene option').count()) === 51, 'missing scenes')
  await play(55)
  const first = await read()
  await page.screenshot({ path: 'signals.png' })
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction((p) => +document.querySelector('#position').value === p - 1, first.pos)
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction((p) => +document.querySelector('#position').value === p, first.pos)
  verify(JSON.stringify(first) === JSON.stringify(await read()), 'rewind drift')
  await go('dropHalf')
  await page.click('#mouthView')
  await play(65)
  const fruit = await read()
  verify(parseFloat(fruit.food) > 0, fruit)
  await page.screenshot({ path: 'taste.png' })
  await page.selectOption('#channel', 'atlas')
  await page.waitForFunction(() => document.querySelector('#neuralCloud').dataset.ready === 'true')
  await page.locator('#position').evaluate((v) => {
    v.value = 33
    v.dispatchEvent(new Event('input'))
  })
  await page.waitForFunction(
    () =>
      +document.querySelector('#position').value === 33 &&
      +document.querySelector('#neuralCloud').dataset.visible > 0,
  )
  await page.screenshot({ path: 'atlas.png' })
  await go('dropWater')
  await page.selectOption('#channel', 'drinking')
  await play(70)
  const water = await read()
  verify(parseFloat(water.water) > 0, water)
  await go('screenPair')
  await page.selectOption('#channel', 'circuit')
  await play(5)
  await page.selectOption('#fly', { index: 1 })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('#panels')
  await page.waitForTimeout(250)
  const phone = await read()
  verify(phone.phys && phone.activity && phone.overflow <= 1, phone)
  await page.screenshot({ path: 'phone.png' })
  verify(!errors.length, errors)
  return { first, fruit, water, phone }
}
