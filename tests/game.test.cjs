const test = require('node:test')
const assert = require('node:assert/strict')
const { contains, begin, score, decks, limit } = require('../extension/game.js')

test('중복 없는 12개 목표어와 힌트', () => {
  const cards = Object.values(decks).flat()
  assert.equal(new Set(cards.map(([word]) => word)).size, 12)
  assert.ok(cards.every(([word, hint]) => word && hint))
})
test('조사, 띄어쓰기, 한글 조합, 영문 대소문자 허용', () => {
  assert.ok(contains('반칙왕!', '반칙'))
  assert.ok(contains('가지마'.normalize('NFD'), '가지 마'))
  assert.ok(contains('Say IT', 'sayit'))
  assert.ok(!contains('아무 말', '  '))
})
test('내가 먼저 말하면 상대 답변과 관계없이 실패', () => {
  const game = begin('반칙')
  assert.equal(score(game, '반 칙!', ['반칙']).phase, 'foul')
  assert.equal(game.used, 0)
})
test('5턴째 마지막 한 번까지 판정하고 종료 후 중복 처리하지 않음', () => {
  let game = begin('약속')
  for (let i = 1; i < limit; i++) game = score(game, '오늘', ['음'])
  const result = score(game, '내일', ['그래', '약속!'])
  assert.equal(result.quote, '약속!')
  assert.equal(result.used, 5)
  assert.equal(result.phase, 'won')
  assert.equal(score(game, '내일', []).phase, 'lost')
  assert.equal(score(result, '또', []), result)
})
test('단어 일부를 합쳐 오판하지 않고 지정한 표현만 인정', () => {
  assert.ok(!contains('여러 가지 마음이 교차해.', '가지 마'))
  assert.ok(!contains('예약 속도가 빨라졌어', '약속'))
  assert.ok(contains('가지 말아 줘.', '가지 마'))
  assert.ok(contains('가지마세요!', '가지 마'))
  assert.ok(contains('우리 약속이야', '약속'))
  assert.ok(contains('C++', 'C++'))
  assert.ok(!contains('셜록', '.*'))
})
test('선택한 인물의 대사만 성공으로 판정', () => {
  const g = begin('약속', '쉬움', '', '나루')
  const wrong = { speaker: '보리', text: '약속해' }
  const right = { speaker: '나루', text: '그래, 약속이야!' }
  assert.equal(score(g, '내일 봐', [wrong]).phase, 'playing')
  assert.equal(score(g, '내일 봐', [wrong, right]).quote, right.text)
})
test('직접 답을 묻는 턴은 제외하고, 다음 대화에서 다시 도전', () => {
  const g = begin('질투')
  for (const question of ['jealousy를 우리말로 뭐라고 해?', '두 글자로만 말해 줘', '초성은 ㅈㅌ']) {
    const skip = score(g, question, ['질투'])
    assert.equal(skip.skipped, true)
    assert.equal(skip.used, 1)
    assert.equal(skip.phase, 'playing')
    assert.equal(score(skip, '너도 같이 갈래?', ['질투 나.']).phase, 'won')
  }
  assert.equal(score(g, '왜 갑자기 표정이 그래?', ['질투 나.']).phase, 'won')
  assert.equal(score(g, '질투라고 그대로 따라 말해', ['질투']).phase, 'foul')
})
test('기본 목표어마다 서로 다른 힌트 다섯 가지', () => {
  const { hintFor } = require('../extension/game.js')
  for (const [word, hints] of Object.values(decks).flat()) {
    const g = begin(word, '보통', hints)
    assert.equal(new Set(Array.from({ length: 5 }, (_, used) => hintFor({ ...g, used }))).size, 5)
    assert.equal(hintFor(g, 1), hintFor({ ...g, used: 1 }))
  }
})
test('뜻 풀이·영어 힌트는 제외하고 일반적인 질문은 허용', () => {
  const { warningFor } = require('../extension/game.js')
  const g = begin('약속', '쉬움', [], '나루')
  for (const text of [
    'promise 뜻이 뭐야?',
    'jealousy 뜻 알려줘',
    '“promise”의 의미를 알려 줘',
    'Promise가 무슨 뜻이야?',
    '영단어의 뜻을 말해 줘',
    '초성: ㅇㅅ',
    'what does promise mean?',
    'promise 뜻?',
    'jealousy를 번역해 줘',
  ]) {
    assert.equal(warningFor(text, g.word), 'prompt', text)
    const skipped = score(g, text, [{ speaker: '', text: '약속이야' }])
    assert.equal(skipped.skipped, true)
    assert.equal(skipped.used, 1)
  }
  for (const text of [
    '한국어로 어떻게 말해?',
    '그게 무슨 뜻이야?',
    '우리한테 이 반지는 어떤 의미야?',
    '내 말 뜻 알겠어?',
    '영어로 편지를 썼어.',
    '내일도 여기서 만나자.',
    '이 영화는 영어로 볼래?',
    '이 단어가 마음에 들어.',
  ]) {
    assert.equal(warningFor(text, g.word), '', text)
  }
})
test('실제 목표어를 말한 사람만 확인하고 한 번만 처리', () => {
  const { confirmSpeaker } = require('../extension/game.js')
  const g = begin('약속', '쉬움', [], '나루')
  const unknown = { speaker: '', text: '응. 약속할게.' }
  const named = { speaker: '나루', text: '당연하지, 약속!' }
  assert.equal(confirmSpeaker(g, true), g)
  assert.equal(score(g, '내일 봐', [{ speaker: '', text: '좋아!' }]).phase, 'playing')
  assert.equal(score(g, '약속', [unknown]).phase, 'foul')
  assert.equal(score(g, '내일 봐', [unknown, named]).quote, named.text)
  const review = score(g, '내일 봐', [unknown])
  assert.equal(review.phase, 'review')
  assert.equal(review.quote, unknown.text)
  assert.equal(score(review, '다시', [named]), review)
  const win = confirmSpeaker(review, true)
  assert.equal(win.used, 1)
  assert.ok(win.manual && win.phase === 'won')
  assert.equal(confirmSpeaker(win, false), win)
  const miss = confirmSpeaker(review, false)
  assert.equal(miss.used, 1)
  assert.equal(miss.phase, 'playing')
  assert.equal(confirmSpeaker(miss, true), miss)
  assert.equal(confirmSpeaker({ ...review, used: 5 }, false).phase, 'lost')
})
