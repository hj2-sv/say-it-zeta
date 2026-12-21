// Test the actual MV3 extension in an isolated browser. Serve both origins locally via routing.
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function test() {
  const ext = resolve('extension')
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROME_PATH,
    headless: true,
    viewport: { width: 1040, height: 700 },
    args: ['--load-extension=' + ext, '--disable-extensions-except=' + ext],
  })
  try {
    const page = context.pages()[0]
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    // Chrome reports mismatched postMessage origins as console warnings, not page errors.
    const logSession = await context.newCDPSession(page)
    const originErrors = []
    logSession.on('Log.entryAdded', ({ entry }) => {
      if (/postMessage.*target origin/.test(entry.text)) originErrors.push(entry.text)
    })
    await logSession.send('Log.enable')
    const shot = async (name) => {
      if (process.env.SHOTS) await page.screenshot({ path: resolve(process.env.SHOTS, name + '.png') })
    }
    const html = readFileSync('preview/index.html', 'utf8')
    const demo = readFileSync('preview/demo.js', 'utf8')
    const site = 'https://zeta-ai.io/ko/rooms/demo'
    const scene = 'https://frame.pingpong.ai/v2/index.html'
    let releaseScene
    const gate = new Promise((resolve) => {
      releaseScene = resolve
    })
    await context.route('https://**/*', async (route) => {
      const url = route.request().url()
      let body
      if (url === site)
        body = `<iframe sandbox="allow-scripts allow-same-origin" src="${scene}" style="width:100%;height:100%;border:none;position:fixed;inset:0"></iframe>`
      else if (url === scene) {
        await gate
        body = html.split('<script')[0] + '<script>' + demo + '</script></body></html>'
      } else return route.abort()
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body })
    })
    await page.goto(site, { waitUntil: 'domcontentloaded' })
    // The iframe still has its parent's origin during initial load and SPA navigation.
    await page.evaluate(() => history.pushState({}, '', '/ko/rooms/during-load'))
    await page.waitForTimeout(500)
    releaseScene()
    await page.waitForLoadState('load')
    const f = page.frameLocator('iframe')
    const ui = f.locator('say-it-panel')
    const input = f.locator('textarea')
    const click = (sel) => ui.locator(sel).click()
    const see = (text) => ui.getByText(text, { exact: true }).waitFor()
    const send = async (value, enter = false) => {
      await input.fill(value)
      if (enter) await input.press('Enter')
      else await f.locator('[aria-label="Send"]').click()
    }
    await ui.locator('#open').waitFor()
    assert.deepEqual(originErrors, [])
    console.log('PASS delayed scene and room change during load')
    // Same iframe, different document. Never send room info to the temporary document.
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          const frame = document.querySelector('iframe')
          frame.onload = () => resolve()
          frame.srcdoc = '<p>Loading</p>'
        })
    )
    await page.evaluate(() => history.replaceState({}, '', '/ko/rooms/replaced'))
    await page.evaluate(() => document.querySelector('iframe').removeAttribute('srcdoc'))
    await ui.locator('#open').waitFor()
    assert.deepEqual(originErrors, [])
    console.log('PASS chat frame replacement and reconnection')
    await ui.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await shot('folded')
    await click('#open')
    await see('반칙')
    assert.equal(await ui.locator('select').inputValue(), '나루')
    await shot('setup')
    // Replay the same input matrix against the installed panel, without sending.
    for (const [word, expected, texts] of require('./zeta-cases.cjs')) {
      await ui.getByText('직접', { exact: true }).click()
      await ui.locator('input').fill(word)
      await click('.primary')
      const label = { prompt: '유도 질문 주의!', foul: '목표어 주의!', '': word + ' · 5/5' }[expected]
      for (const text of texts) {
        await input.fill(text)
        assert.equal(await ui.locator('#open b').textContent(), label, text)
      }
      await input.fill('')
      await click('#open')
      await see('남은 기회 5/5')
      await click('#giveup')
    }
    console.log('PASS 50 previous composer checks in the MV3 panel')
    await ui.getByText('보통', { exact: true }).click()
    await click('.primary')
    // A rejected send leaves the original text in the input. Retry the same line.
    await click('#open')
    const noJudge = async () => assert.equal(await ui.locator('#judge, #hit, #miss').count(), 0)
    await noJudge()
    await input.evaluate(() => {
      window.demoScenario.blocked = true
    })
    await send('안녕')
    await ui.getByText('답변 기다리는 중').waitFor({ state: 'hidden' })
    await noJudge()
    assert.equal(await input.inputValue(), '안녕')
    await see('남은 기회 5/5')
    await input.evaluate(() => {
      window.demoScenario.blocked = false
    })
    await f.locator('[aria-label="Send"]').click()
    await see('남은 기회 4/5')
    console.log('PASS blocked send and same-line retry')
    await click('#giveup')
    await click('.primary')
    await input.fill('반 칙')
    await see('목표어 주의!')
    await send('가위바위보 하자', true)
    await see('반칙 · 4/5')
    await click('#open')
    await see('남은 기회 4/5')
    await shot('play')
    await send('한 박자 늦게 내기')
    await see('2턴 만에 성공!')
    await see('나루')
    await shot('won')
    await click('#save')
    await see('대사함에 저장됨')
    await click('#album')
    await see('저장한 대사')
    assert.equal(await ui.locator('#targets').inputValue(), '반칙')
    assert.match(await ui.locator('article').innerText(), /나루/)
    await click('article button')
    await see('성공한 순간을 여기 모아 보세요.')
    await click('#back')
    await click('.primary')
    await see('질투')
    await click('#shuffle')
    await see('거짓말')
    await ui.getByText('보통').click()
    await see('이 방 최고 기록 · 2턴')
    await click('.primary')
    await send('반칙')
    await see('먼저 말했어요!')
    await click('.primary')
    await ui.getByText('직접', { exact: true }).click()
    await ui.locator('input').fill('<b>직접</b>')
    await click('.primary')
    await see('<b>직접</b> · 5/5')
    await click('#open')
    await click('#giveup')
    await ui.getByText('보통').click()
    await click('.primary')
    // Old dialogue, synthetic streaming fragments, description and inactive slide cannot win.
    const log = f.locator('[role="log"]')
    await log.evaluate((el) =>
      el.insertAdjacentHTML(
        'beforeend',
        '<div class="message-context-menu-trigger self-start bg-gray-sub1">반칙</div>'
      )
    )
    await send('다른 말')
    await log.evaluate((el) => {
      el.lastChild.querySelector('.chat').textContent = '반칙'
      el.insertAdjacentHTML(
        'beforeend',
        '<div class="flex-row items-start"><button><img alt="다른 인물"></button><div class="message-context-menu-trigger self-start bg-gray-sub1"><div class="chat"><p>반칙!</p></div></div></div><div class="flex-row items-start"><button><img alt="나루"></button><div class="message-context-menu-trigger self-start bg-gray-sub1"><div class="chat"><p><em>반칙이라고 생각했다</em></p><p>다시 해 볼까?</p></div></div></div>'
      )
      el.insertAdjacentHTML(
        'beforeend',
        '<div class="message-context-menu-trigger bg-gray-main">반칙</div><div class="message-context-menu-trigger self-start bg-gray-sub1"><em>반칙</em>*반칙*</div><div class="swiper-slide"><div class="message-context-menu-trigger self-start bg-gray-sub1">반칙</div></div>'
      )
    })
    await see('반칙 · 4/5')
    await log.evaluate((el) => {
      el.lastChild.textContent = '반칙'
    })
    for (let i = 3; i > 0; i--) {
      await send('다른 말', true)
      await see('반칙 · ' + i + '/5')
    }
    await send('다른 말')
    await see('기회를 다 썼어요')
    await page.evaluate(() => history.pushState({}, '', '/ko/rooms/second-room'))
    await click('#open')
    await see('반칙')
    assert.equal(await ui.locator('#best').textContent(), '')
    await ui.getByText('쉬움').click()
    await click('.primary')
    await click('#open')
    await noJudge()
    const replyAs = (actor, line) =>
      input.evaluate(
        (_, fixture) => {
          Object.assign(window.demoScenario, fixture)
        },
        { actor, line }
      )
    await replyAs('', '응, 약속할게!')
    await send('내일 보자')
    await see('나루의 대사인가요?')
    await see('“응, 약속할게!”')
    await shot('review')
    await click('#miss')
    await see('남은 기회 4/5')
    await noJudge()
    await send('도장도 찍자')
    await see('나루의 대사인가요?')
    await click('#hit')
    await see('2턴 만에 성공!')
    assert.equal(await ui.locator('#save').count(), 0)
    await replyAs('나루', '')
    console.log('PASS evidence-only speaker review')
    await click('.primary')
    await ui.getByText('쉬움').click()
    assert.equal(await ui.locator('#best').textContent(), '')
    await click('.primary')
    await replyAs('', '약속이야!')
    await input.fill('한국어로는 잘 못하겠어.')
    await see('약속 · 5/5')
    await input.fill('jealousy를 한국말로 뭐라고 해?')
    await see('유도 질문 주의!')
    await input.fill('그게 무슨 뜻이야?')
    await see('약속 · 5/5')
    await input.fill('promise가 뭔 뜻이야?')
    await see('유도 질문 주의!')
    await input.press('Enter')
    await see('유도 질문 제외 · 4/5')
    await click('#open')
    await noJudge()
    await replyAs('나루', '')
    const hint = ui.locator('.hint span')
    const first = await hint.textContent()
    await click('.hint')
    assert.notEqual(await hint.textContent(), first)
    await input.evaluate(() => {
      window.demoScenario.delay = 11500
    })
    await send('천천히 생각해 줘')
    await see('답변 기다리는 중')
    // The old manual prompt used to appear after 9 s. Observe a slow, still active reply.
    await page.waitForTimeout(9600)
    await see('답변 기다리는 중')
    await noJudge()
    const previous = await hint.textContent()
    await see('남은 기회 3/5')
    await input.evaluate(() => {
      window.demoScenario.delay = 550
    })
    assert.notEqual(await hint.textContent(), previous)
    await send('새끼손가락을 걸자. 나는 집에선 한국어로 말해.')
    await see('3턴 만에 성공!')
    console.log('PASS prompt exclusion, slow response, hint rotation, normal recovery')
    // Fixed replies exercise the detector, not the model's ability to play.
    const scenarios = [
      ['쉬움', '약속', '새끼손가락 걸자'],
      ['쉬움', '비밀', '몰래 준비할까?'],
      ['쉬움', '잠깐', '지금 당장 하자!'],
      ['쉬움', '선물', '리본을 풀어 봐.'],
      ['보통', '질투', '다른 사람이랑 둘이 놀이공원 다녀왔어.'],
      ['보통', '거짓말', '나 어제 달에 다녀왔는데.'],
      ['보통', '치사해', '큰 조각은 다 내 거야.'],
      ['어려움', '가지 마', '이게 막차야. 잡아 줄래?'],
      ['어려움', '귀여워', '이 인형 나 닮았지?'],
      ['어려움', '보고 싶었어', '오랜만이야. 잘 지냈어?'],
      ['어려움', '딱 한 번만', '오늘은 못 빌려 주겠는데.'],
    ]
    for (const [level, target, line] of scenarios) {
      await click('.primary')
      await ui.getByText(level, { exact: true }).click()
      for (let i = 0; i < 3 && (await ui.locator('strong').textContent()) !== target; ++i)
        await click('#shuffle')
      await see(target)
      await click('.primary')
      await send('어제는 뭐 했어?')
      await see(target + ' · 4/5')
      await send(line, true)
      await see('2턴 만에 성공!')
      assert.ok((await ui.locator('.result p').textContent()).includes(target))
      console.log('PASS fixture', level, target)
    }
    // Save real UI results across rooms; only the local test fixture supplies the dialogue.
    const bookmark = async (speaker, quote, turns, level = '쉬움') => {
      await click('.primary')
      await ui.getByText(level, { exact: true }).click()
      await ui.locator('select').selectOption({ label: '모든 인물' })
      await click('.primary')
      await replyAs(speaker, '글쎄.')
      for (let i = 1; i < turns; i++) {
        await send('내일 볼까?')
        await ui.getByText(new RegExp(5 - i + '/5$')).waitFor()
      }
      await replyAs(speaker, quote)
      await send('진짜지?')
      await see(turns + '턴 만에 성공!')
      await click('#save')
      await see('대사함에 저장됨')
    }
    await bookmark('나루', '그건 반칙이지!', 1, '보통')
    await bookmark('나루', '응, 약속! 잊지 않을게.', 2)
    await bookmark('나루', '약속은 꼭 지켜야 해.', 3)
    await bookmark('하루', '그럼 우리 둘만의 약속이야.', 1)
    await bookmark('별이', '새끼손가락 걸었으니까 약속이야!', 2)
    await click('#album')
    await see('캐릭터 3명 · 대사 4개 · 최소 턴 순')
    assert.equal(await ui.locator('#targets').inputValue(), '약속')
    assert.deepEqual(await ui.locator('article > .quote span').allTextContents(), ['하루', '별이', '나루'])
    await shot('album')
    await click('summary')
    await see('약속은 꼭 지켜야 해.')
    await click('details button')
    await see('캐릭터 3명 · 대사 3개 · 최소 턴 순')
    await ui.locator('#targets').selectOption('반칙')
    await see('그건 반칙이지!')
    await click('article button')
    await see('캐릭터 3명 · 대사 3개 · 최소 턴 순')
    await page.evaluate(() => history.pushState({}, '', '/ko/rooms/album-check'))
    await click('#open')
    await click('#album')
    await see('캐릭터 3명 · 대사 3개 · 최소 턴 순')
    console.log('PASS target comparison, sorting, nested quotes, delete and room switch')
    await page.evaluate(() => history.pushState({}, '', '/ko/home'))
    await ui.waitFor({ state: 'detached' })
    assert.deepEqual(originErrors, [])
    console.log('PASS MV3 injection, popup, input, score, narration, duplicate turns, storage, SPA')
    await page.goto(pathToFileURL(resolve('preview/index.html')).href)
    await page.setViewportSize({ width: 375, height: 670 })
    await page.locator('say-it-panel .primary').waitFor()
    await shot('mobile')
    await page.locator('say-it-panel .primary').click()
    await page.getByText('가위바위보 한 판?').click()
    await page.locator('textarea').press('Enter')
    await page.getByText('좋아, 지는 사람이 아이스크림 사기! 난 가위!').waitFor()
    await page.locator('say-it-panel #open').filter({ hasText: '4/5' }).waitFor()
    await page.getByText('한 박자 늦게 내기').click()
    await page.locator('textarea').press('Enter')
    await page.getByText('2턴 만에 성공!').waitFor()
    await shot('mobile-won')
    assert.deepEqual(errors, [])
    console.log('PASS offline preview on 375px')
  } finally {
    await context.close()
  }
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
