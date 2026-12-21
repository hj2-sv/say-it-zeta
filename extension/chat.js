// Keep site-specific selectors and timing out of the rules and UI.
;(() => {
  const preview = location.protocol === 'file:' && !globalThis.chrome?.runtime?.id
  const site = 'https://zeta-ai.io'
  const settleDelayMs = 300
  const observationLimitMs = 120000
  const composer = 'textarea[aria-label="내용 입력하기"]'
  const send = '[aria-label="Send"]'
  const retry = '[aria-label="Regenerate answers"]'
  const user =
    '.message-context-menu-trigger.bg-bubble-user, [data-sentry-component="RightTextContent"] [data-sentry-component="ChatBubbleContainer"]'
  const character =
    '.message-context-menu-trigger.self-start.bg-gray-sub1, [data-sentry-component="LeftTextContent"] [data-sentry-component="ChatBubbleContainer"]'
  const narration = '.message-context-menu-trigger.bg-gray-main, [data-sentry-component="NarratorBubble"]'

  function bubbles(log, selector) {
    return Array.from(log.querySelectorAll(selector)).filter(
      (node) => !node.closest('.swiper-slide:not(.swiper-slide-active), [aria-hidden="true"]')
    )
  }

  function textOf(bubble, speechOnly) {
    const content = (bubble.querySelector('.chat') || bubble).cloneNode(true)
    content.querySelectorAll('button, svg, .caption1').forEach((el) => el.remove())
    if (speechOnly) {
      content.querySelectorAll('em, i, .italic').forEach((el) => el.remove())
      return content.textContent.replace(/\*[^*]*\*/g, '').trim()
    }
    return content.textContent.trim()
  }

  function speakerOf(node) {
    const row = node.closest('.flex-row.items-start, [data-sentry-component="LeftTextContent"]')
    return (
      row?.querySelector('button img[alt]')?.alt.trim() ||
      row?.querySelector('.caption1')?.textContent.trim() ||
      ''
    )
  }
  function cast() {
    const log = document.querySelector('[role="log"]')
    if (!log) return []
    return [...new Set(bubbles(log, character).reverse().map(speakerOf).filter(Boolean))]
  }
  function linesOf(node) {
    const speaker = speakerOf(node)
    const paragraphs = Array.from(node.querySelectorAll('.chat p'))
    return (paragraphs.length ? paragraphs : [node])
      .map((p) => ({ speaker, text: textOf(p, true) }))
      .filter((line) => line.text)
  }

  function messageKey(el) {
    const row = el?.closest('[data-key^="message-"], [aria-label^="message-"]')
    return row?.dataset.key || row?.getAttribute('aria-label')
  }

  function mount(room) {
    let pending, settleTimer, stopTimer
    const controller = new AbortController()
    const opts = { capture: true, signal: controller.signal }
    const observer = new MutationObserver(schedule)
    const input = () => document.querySelector(composer)

    const panel = createSayPanel(room, preview, clear, () => input()?.value || '', cast)
    function clear() {
      const text = pending?.text || ''
      observer.disconnect()
      clearTimeout(settleTimer)
      clearTimeout(stopTimer)
      pending = null
      panel.waiting(false)
      return text
    }
    function finish(lines) {
      panel.finish(clear(), lines)
      panel.warn(input()?.value || '')
    }
    function schedule() {
      clearTimeout(settleTimer)
      settleTimer = setTimeout(check, settleDelayMs)
    }
    function check() {
      if (!pending) return
      const log =
        document.querySelector('[role="log"][aria-label="Chat messages"]') ||
        document.querySelector('[role="log"]')
      if (!log) return
      const latest = bubbles(log, user).at(-1)
      if (!latest || latest === pending.prev || (pending.key && messageKey(latest) === pending.key)) {
        // Web limits can leave the unsent draft and enabled Send button intact.
        // Keep watching for late delivery without locking the panel or spending a turn.
        if (
          input()?.value === pending.text &&
          document.querySelector(send)?.matches(':enabled:not([aria-disabled="true"])')
        ) {
          pending.unconfirmed = true
          panel.waiting(false)
        }
        return
      }
      // Ignore loaded history, rerolls, incomplete replies and the user's own bubble.
      const clean = (str) => SayGame.normalize(str.replaceAll('*', ''))
      if (clean(textOf(latest, false)) !== clean(pending.text)) return
      pending.unconfirmed = false
      panel.waiting(true)
      const complete = document.querySelector(retry)
      if (!complete || complete.matches(':disabled, [aria-disabled="true"]')) return
      if (
        document.querySelector(send)?.matches(':disabled, [aria-disabled="true"]') &&
        complete === pending.oldRetry
      )
        return
      const after = (node) => latest.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
      const replies = bubbles(log, character + ', ' + narration).filter(after)
      if (!replies.length) return
      const lines = replies.filter((node) => !node.closest(narration)).flatMap(linesOf)
      finish(lines)
    }

    // Listen only while the player is attempting a turn. Never submit or cancel a site event.
    function capture() {
      if (!panel.active()) return
      const text = input()?.value
      if (!text?.trim() || document.querySelector(send)?.matches(':disabled, [aria-disabled="true"]')) return
      const log = document.querySelector('[role="log"]')
      const prev = log && bubbles(log, user).at(-1)
      if (pending && !pending.unconfirmed && pending.prev === prev && pending.text === text) return
      if (pending) check()
      if (!panel.active()) return
      clear()
      panel.waiting(true)
      pending = { text, prev, key: messageKey(prev), oldRetry: document.querySelector(retry) }
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributeFilter: ['disabled', 'aria-disabled', 'aria-label'],
      })
      schedule()
      // A slow generation is not a scoring error. Wait for the completion control.
      // Limit observation in broken layouts without ever prompting on a timer.
      stopTimer = setTimeout(() => {
        check()
        if (!pending) return
        if (pending.unconfirmed) return clear()
        observer.disconnect()
        panel.waiting(false)
      }, observationLimitMs)
    }
    document.addEventListener(
      'click',
      (e) => {
        if (e.target.closest(send)) capture()
      },
      opts
    )
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && e.target.matches(composer)) capture()
      },
      opts
    )
    document.addEventListener(
      'submit',
      (e) => {
        if (e.target.querySelector(composer)) capture()
      },
      opts
    )
    document.addEventListener(
      'input',
      (e) => {
        if (e.target.matches(composer)) panel.warn(e.target.value)
      },
      opts
    )
    return () => {
      clear()
      controller.abort()
      panel.remove()
    }
  }

  let room, unmount
  function select(next) {
    if (room === next) return
    unmount?.()
    room = next
    unmount = next ? mount(next) : null
  }
  if (preview) select('preview')
  else if (window.parent !== window && location.ancestorOrigins[0] === site) {
    const channel = new MessageChannel()
    channel.port1.onmessage = (e) => {
      if (e.data?.type !== 'say-it:room') return
      const id = e.data.room
      if (id === null || (typeof id === 'string' && /^[\w-]+$/.test(id))) select(id)
    }
    window.parent.postMessage({ type: 'say-it:ready' }, site, [channel.port2])
  }
})()
