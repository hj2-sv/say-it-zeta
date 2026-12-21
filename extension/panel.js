// Separate the floating interface from the site's DOM and keyboard shortcuts.
function createSayPanel(room, preview, resetTurn, draft, cast) {
  const { decks, limit, normalize, warningFor, hintFor } = SayGame
  const maxSavedQuotes = 30
  const host = document.createElement('say-it-panel')
  const root = host.attachShadow({ mode: 'open' })
  const sheet = document.createElement('link')
  sheet.rel = 'stylesheet'
  sheet.href = preview ? '../extension/panel.css' : chrome.runtime.getURL('panel.css')
  const card = document.createElement('section')
  card.setAttribute('aria-label', 'SAY IT! 대사 챌린지')
  card.setAttribute('aria-live', 'polite')
  root.append(sheet, card)
  document.body.append(host)
  for (const event of ['keydown', 'keyup', 'keypress'])
    root.addEventListener(event, (e) => e.stopPropagation())

  const icon = `<svg viewBox="0 0 40 36" width="36" height="33" aria-hidden="true">
    <path fill="#62f3c5" fill-rule="evenodd" d="M16 1h8a15 15 0 0 1 0 30h-9L5 35l2-7A15 15 0 0 1 16 1Z M23 5 12 18h7l-2 9 11-13h-7Z"/>
  </svg>`
  const brand = icon + '<b>SAY IT!</b>'
  const header = `<header>${brand}<button id="album" aria-label="저장한 대사">대사함</button><button id="fold" aria-label="접기">−</button></header>`
  const shuffle = `<button id="shuffle" aria-label="다른 목표어"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2 5h3q2 0 4 3m6 8q2 3 4 3h3m-3-3 3 3-3 3M2 19h3c6 0 8-14 14-14h3m-3-3 3 3-3 3"/>
  </svg></button>`
  const bulb = `<svg width="21" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffdf67" stroke-width="1.8" stroke-linecap="round"><path d="M9 18c0-4-3-4-3-8a6 6 0 1 1 12 0c0 4-3 4-3 8ZM10 21h4M2 10H1m22 0h-1M4 3l1 1m14 0 1-1"/></svg>`
  const check = `<svg width="96" height="68" viewBox="0 0 96 68" aria-hidden="true">
    <circle cx="48" cy="35" r="25" fill="#62f3c5"/><path d="m35 35 10 10 27-27" stroke="#191a20" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path fill="#ffe472" d="m81 1 3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM10 38l2.5 7L20 48l-7.5 2.5L10 58l-2.5-7.5L0 48l7.5-3Z"/>
  </svg>`
  const get = (selector) => root.querySelector(selector)
  let level = '보통'
  let index = 0
  let custom = ''
  let game = null
  let folded = !preview
  let warning = ''
  let hintOffset = 0
  let waiting = false
  let albumWord = ''
  let selected = ''
  let albumOpen = false
  let saved = []
  const best = {}
  const key = (word) => 'best:' + room + ':' + word
  const storage = preview ? null : chrome.storage.local

  // Persist only explicit bookmarks. Keep private quotes out of the DOM until opened.
  const collection = 'saved-quotes'
  const loaded = storage?.get(collection).then((data) => {
    saved = data[collection] || []
  })
  function editSaved(next) {
    saved = next.slice(0, maxSavedQuotes)
    return storage?.set({ [collection]: saved })
  }
  async function readSaved() {
    await loaded
    if (storage) saved = (await storage.get(collection))[collection] || []
  }
  function sameQuote(a, b) {
    return a.speaker === b.speaker && a.word === b.word && a.quote === b.quote
  }
  function quoteRow(item) {
    const row = document.createElement('div')
    row.className = 'quote'
    row.innerHTML = '<div><span></span><small></small><button title="이 대사 삭제">삭제</button></div><p></p>'
    row.querySelector('span').textContent = item.speaker || '이름 미확인'
    row.querySelector('small').textContent = item.used + '턴'
    row.querySelector('p').textContent = item.quote
    row.querySelector('button').onclick = async () => {
      await readSaved()
      await editSaved(saved.filter((entry) => !(sameQuote(entry, item) && entry.used === item.used)))
      render()
    }
    return row
  }
  function album() {
    card.innerHTML =
      header +
      `
      <h3>저장한 대사</h3>
      <select id="targets" aria-label="비교할 목표어"></select>
      <small class="guide" id="summary"></small>
      <div class="list"></div><button id="back">돌아가기</button>`
    get('#back').onclick = () => {
      albumOpen = false
      render()
    }
    const list = get('.list')
    const picker = get('#targets')
    if (!saved.length) {
      picker.remove()
      list.textContent = '성공한 순간을 여기 모아 보세요.'
      return
    }
    // Read the original flat bookmarks without rewriting existing user data.
    const groups = new Map()
    for (const item of saved) {
      const id = normalize(item.word)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(item)
    }
    for (const [id, items] of groups) picker.add(new Option(items[0].word, id))
    if (!groups.has(albumWord)) albumWord = picker.value
    picker.value = albumWord
    function compare() {
      albumWord = picker.value
      const items = groups.get(albumWord)
      const cast = new Map()
      for (const item of [...items].sort((a, b) => a.used - b.used)) {
        const name = item.speaker || ''
        if (!cast.has(name)) cast.set(name, [])
        cast.get(name).push(item)
      }
      const names = cast.size - Number(cast.has(''))
      get('#summary').textContent = `캐릭터 ${names}명 · 대사 ${items.length}개 · 최소 턴 순`
      list.replaceChildren()
      list.scrollTop = 0
      for (const [first, ...others] of cast.values()) {
        const article = document.createElement('article')
        article.append(quoteRow(first))
        if (others.length) {
          const details = document.createElement('details')
          const summary = document.createElement('summary')
          summary.textContent = '다른 대사 ' + others.length + '개'
          details.append(summary, ...others.map(quoteRow))
          article.append(details)
        }
        list.append(article)
      }
    }
    picker.onchange = compare
    compare()
  }
  // Only predefined targets get a persistent personal best.
  const words = Object.values(decks)
    .flat()
    .map(([word]) => word)
  storage?.get(words.map(key)).then((values) => {
    for (const word of words) best[word] = Math.min(best[word] ?? Infinity, values[key(word)] ?? Infinity)
    showBest()
  })
  function showBest() {
    const tag = get('#best')
    if (!tag) return
    const record = best[tag.dataset.word]
    tag.textContent = Number.isFinite(record) ? `이 방 최고 기록 · ${record}턴` : ''
  }
  function choose(nextLevel, nextIndex = 0) {
    resetTurn()
    level = nextLevel
    index = nextIndex
    game = null
    warning = ''
    folded = false
    render()
  }
  function setup() {
    const direct = level === '직접'
    const [word, hints] = direct ? [custom, []] : decks[level][index]
    const levels = [...Object.keys(decks), '직접']
    card.innerHTML =
      header +
      `
      <nav>${levels.map((l) => `<button aria-pressed="${l === level}">${l}</button>`).join('')}</nav>
      <div class="setup">
        <div class="target">${direct ? '<input aria-label="목표어" maxlength="20" placeholder="목표어 입력" autocomplete="off">' : '<strong></strong>' + shuffle}</div>
        <p>직접 말하지 않고 ${limit}턴 안에 듣기</p>
        <small class="guide">뜻·번역·초성으로 답을 물으면 한 턴을 써요.</small>
        <div class="meta"><select aria-label="대사를 들을 인물"></select><small id="best"></small></div>
        <button class="primary" type="button">도전 시작</button>
      </div>`
    for (const button of root.querySelectorAll('nav button'))
      button.onclick = () => choose(button.textContent)
    const select = get('select')
    const names = cast()
    select.add(new Option('모든 인물', ''))
    for (const name of names) select.add(new Option(name, name))
    select.hidden = !names.length
    select.value = names.includes(selected) ? selected : names[0] || ''
    if (selected === '*') select.value = ''
    select.onchange = () => {
      selected = select.value || '*'
    }
    if (direct) {
      const input = get('input')
      input.value = custom
      input.oninput = () => {
        custom = input.value
        get('.primary').disabled = !normalize(custom)
      }
      input.oninput()
      input.focus()
    } else {
      get('strong').textContent = word
      get('#shuffle').type = 'button'
      get('#shuffle').onclick = () => choose(level, (index + 1) % decks[level].length)
      get('#best').dataset.word = word
      showBest()
    }
    // The scene sandbox disallows form submission. Start entirely within the panel.
    if (direct)
      get('input').onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) get('.primary').click()
      }
    get('.primary').onclick = () => {
      const target = direct ? custom.trim() : word
      if (!normalize(target)) return
      game = SayGame.begin(target, level, hints, select.value)
      hintOffset = 0
      warning = warningFor(draft(), game.word)
      folded = !preview || innerWidth < 741
      render()
    }
  }
  function playing() {
    const left = limit - game.used
    card.innerHTML =
      header +
      `
      <small class="speaker"></small><strong></strong>
      <div class="meter">${Array.from({ length: limit }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</div>
      <h3>남은 기회 ${left}/${limit}</h3>
      <button class="hint" aria-label="다른 힌트">${bulb}<span></span><em>↻</em></button>
      ${game.skipped ? '<small class="notice">직접 물어본 턴은 성공으로 세지 않아요.</small>' : ''}
      <div class="controls"><button id="giveup">포기</button>
        ${waiting ? '<span role="status">답변 기다리는 중</span>' : ''}</div>`
    get('.speaker').textContent = game.speaker
    const title = get('strong')
    title.textContent = game.word
    if (game.word.length > 6) title.className = 'long'
    const hint = get('.hint')
    hint.disabled = !!warning
    const hintText = get('.hint span')
    hintText.textContent =
      warning === 'foul'
        ? '목표어가 들어 있어요. 보내면 실패해요!'
        : warning === 'prompt'
          ? '답을 직접 묻는 턴은 성공으로 세지 않아요.'
          : hintFor(game, hintOffset)
    hint.onclick = () => {
      hintText.textContent = hintFor(game, ++hintOffset)
    }
    get('#giveup').onclick = () => choose(level, index)
  }
  function review() {
    card.innerHTML =
      header +
      `
      <div class="review"><small>화자 확인 · ${game.used}번째 턴</small>
        <p></p><h3></h3>
        <div><button id="miss">아니요</button><button id="hit">맞아요</button></div>
        <small class="guide">확인 전까지 다음 대화는 집계되지 않아요.</small></div>`
    get('p').textContent = '“' + game.quote + '”'
    get('h3').textContent = game.speaker + '의 대사인가요?'
    const decide = (yes) => {
      if (game?.phase !== 'review') return
      game = SayGame.confirmSpeaker(game, yes)
      if (game.phase === 'playing') warning = warningFor(draft(), game.word)
      render()
    }
    get('#hit').onclick = () => decide(true)
    get('#miss').onclick = () => decide(false)
  }
  function result() {
    const won = game.phase === 'won'
    const foul = game.phase === 'foul'
    card.innerHTML =
      header +
      `<div class="result">
      ${won ? check : '<div class="retry">↻</div>'}
      <h2>${won ? game.used + '턴 만에 성공!' : foul ? '먼저 말했어요!' : '기회를 다 썼어요'}</h2>
      <small class="speaker"></small><p></p><strong></strong>
      ${won && !game.manual ? '<button id="save">대사 저장</button>' : ''}</div>
      <button class="primary">${won ? '다음 도전' : '다시 도전'}</button>`
    get('.speaker').textContent = game.speaker
    const save = get('#save')
    if (save) {
      const { speaker, quote, word, used } = game
      const item = { speaker, quote, word, used }
      const isSaved = () => saved.some((entry) => sameQuote(entry, item) && entry.used <= used)
      const refresh = () => {
        save.disabled = isSaved()
        save.textContent = save.disabled ? '대사함에 저장됨' : '대사 저장'
      }
      refresh()
      save.onclick = async () => {
        save.disabled = true
        await readSaved()
        if (!isSaved()) await editSaved([item, ...saved.filter((entry) => !sameQuote(entry, item))])
        albumWord = normalize(word)
        refresh()
      }
    }
    const quote = get('p')
    quote.textContent = won
      ? game.manual
        ? '직접 판정이 포함된 도전이에요'
        : '“' + game.quote + '”'
      : foul
        ? '다음엔 다른 말로 유도해 봐요.'
        : '다른 상황으로 한 번 더 해 볼까요?'
    quote.title = quote.textContent
    get('strong').textContent = game.word
    get('.primary').onclick = () => {
      if (won && level === '직접') custom = ''
      choose(level, won && decks[level] ? (index + 1) % decks[level].length : index)
    }
  }
  function render() {
    host.toggleAttribute('data-expanded', !folded)
    card.className = (folded ? 'compact ' : 'full ') + (warning ? 'warn' : '')
    if (folded) {
      card.innerHTML = '<button id="open">' + brand + '</button>'
      const label = get('b')
      if (game?.phase === 'playing')
        label.textContent =
          warning === 'foul'
            ? '목표어 주의!'
            : warning === 'prompt'
              ? '유도 질문 주의!'
              : game.skipped && !waiting
                ? '유도 질문 제외 · ' + (limit - game.used) + '/' + limit
                : `${game.word} · ${limit - game.used}/${limit}`
      else if (game?.phase === 'review') label.textContent = '화자 확인'
      else if (game) label.textContent = game.phase === 'won' ? '성공!' : '결과 보기'
      get('#open').onclick = () => {
        folded = false
        render()
      }
    } else {
      if (albumOpen) album()
      else if (!game) setup()
      else if (game.phase === 'playing') playing()
      else if (game.phase === 'review') review()
      else result()
      get('#album').onclick = async () => {
        await readSaved()
        if (!albumOpen && game?.phase === 'won') albumWord = normalize(game.word)
        albumOpen = !albumOpen
        render()
      }
      get('#fold').onclick = () => {
        albumOpen = false
        folded = true
        render()
      }
    }
  }
  function finish(text, lines) {
    if (game?.phase !== 'playing') return
    game = SayGame.score(game, text, lines)
    warning = ''
    if (game.phase !== 'playing') albumOpen = folded = false
    if (
      game.phase === 'won' &&
      !game.manual &&
      level !== '직접' &&
      game.used < (best[game.word] ?? Infinity)
    ) {
      best[game.word] = game.used
      storage?.set({ [key(game.word)]: game.used })
    }
    render()
  }
  render()
  return {
    active: () => game?.phase === 'playing',
    warn(text) {
      if (game?.phase !== 'playing') return
      const next = warningFor(text, game.word)
      if (warning !== next) {
        warning = next
        render()
      }
    },
    waiting(next) {
      if (waiting === next) return
      waiting = next
      if (game?.phase === 'playing') render()
    },
    finish,
    remove: () => host.remove(),
  }
}
