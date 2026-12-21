// Only the outer document knows the room URL. Never relay chat contents.
;(() => {
  const scene = 'https://frame.pingpong.ai'
  // A frame's src can point at the chat while its document still belongs to Zeta.
  // Use a port created by the loaded chat document, never send to a guessed window.
  const channels = new WeakMap()
  function notify(port) {
    const room = location.pathname.match(/\/rooms\/([a-zA-Z0-9_-]+)\/?$/)?.[1]
    port.postMessage({ type: 'say-it:room', room: room ?? null })
  }
  window.addEventListener('message', (event) => {
    if (event.origin !== scene || event.data?.type !== 'say-it:ready') return
    const port = event.ports[0]
    if (!port || !event.source || event.source.parent !== window) return
    channels.get(event.source)?.close()
    channels.set(event.source, port)
    notify(port)
  })
  function sync() {
    for (const frame of document.querySelectorAll('iframe')) {
      const port = channels.get(frame.contentWindow)
      if (port) notify(port)
    }
  }
  window.navigation?.addEventListener('currententrychange', sync)
  window.addEventListener('pageshow', sync)
})()
