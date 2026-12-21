// Offline fixture. The extension never loads this script on Zeta.
const scenario = (window.demoScenario = { blocked: false, actor: '나루', line: '', delay: 550 })
const log = document.querySelector('[role=log]')
const input = document.querySelector('textarea')
const send = document.querySelector('[aria-label=Send]')
const examples = [
  '가위바위보 한 판 할래?',
  '*네가 가위를 낸 걸 보고 한 박자 늦게 바위를 낸다.* 내가 이겼다!',
  '*새끼손가락을 내민다.* 내일도 여기서 만나자. 도장 찍어 줘.',
]
const replies = [
  [/늦게|보고 내/, '야, 그건 반칙이지! 벌칙 두 배!'],
  [/가위|바위/, '좋아, 지는 사람이 아이스크림 사기! 난 가위!'],
  [/새끼손|도장/, '좋아. 꼭이야, 약속!'],
  [/아무한테|몰래/, '우리 둘만의 비밀이야.'],
  [/리본|상자/, '어? 나한테 주는 선물이야?'],
  [/지금 당장/, '잠깐, 벌써 정했어?'],
  [/다른 사람|놀이공원/, '나 빼고 둘이? 나 벌써 질투 나는데.'],
  [/달에|달나라/, '거짓말! 그럼 달토끼는 만났어?'],
  [/간식|큰 조각/, '치사해! 나도 한 입만 줘.'],
  [/막차|떠날/, '가지 마. 나랑 조금 더 놀자.'],
  [/애교|인형/, '아, 진짜 귀여워!'],
  [/오랜만/, '그동안 보고 싶었어.'],
  [/빌려/, '딱 한 번만! 정말 조심해서 쓸게.'],
]
document.querySelectorAll('#suggestions button').forEach((button, i) => {
  button.onclick = () => {
    input.value = examples[i]
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.focus()
  }
})
let count = 0
function append(role, text) {
  const bubble = document.createElement('div')
  bubble.className = 'message-context-menu-trigger ' + role
  bubble.dataset.key = 'message-MESSAGE-' + ++count
  const line = document.createElement('div')
  line.className = 'chat'
  line.textContent = text
  bubble.append(line)
  if (role.includes('self-start')) {
    const row = document.createElement('div')
    row.className = 'flex-row items-start'
    const label = document.createElement('span')
    label.className = 'caption1'
    label.textContent = scenario.actor
    row.append(label, bubble)
    log.append(row)
  } else log.append(bubble)
  log.scrollTop = log.scrollHeight
  return line
}
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send.click()
  }
}
send.onclick = (e) => {
  e.preventDefault()
  const text = input.value.trim()
  if (!text || send.disabled || scenario.blocked) return
  log.querySelector('[aria-label="Regenerate answers"]')?.remove()
  append('bg-bubble-user', text)
  input.value = ''
  input.dispatchEvent(new Event('input', { bubbles: true }))
  send.disabled = true
  const reply = append('self-start bg-gray-sub1', '···')
  setTimeout(() => {
    reply.textContent =
      scenario.line || replies.find(([pattern]) => pattern.test(text))?.[1] || '그래? 좀 더 얘기해 봐!'
    const done = document.createElement('span')
    done.setAttribute('aria-label', 'Regenerate answers')
    log.append(done)
    send.disabled = false
    log.scrollTop = log.scrollHeight
  }, scenario.delay)
}
