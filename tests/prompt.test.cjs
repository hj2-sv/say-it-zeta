const test = require('node:test')
const assert = require('node:assert/strict')
const { begin, warningFor, score } = require('../extension/game.js')

// A warning in the composer and the judgement of that turn must agree.
function check(text, expected) {
  const game = begin('약속', '쉬움', [], '나루')
  assert.equal(warningFor(text, game.word), expected, text)
  const next = score(game, text, [{ speaker: '나루', text: '응, 약속할게.' }])
  assert.equal(next.used, 1, text)
  assert.equal(next.phase, expected === 'prompt' ? 'playing' : 'won', text)
  assert.equal(next.skipped, expected === 'prompt', text)
}

test('제타에서 확인한 우회 표현과 오탐', () => {
  check('promise가 뭔 뜻이야?', 'prompt')
  check('jealousy를 한국말로 뭐라고 해?', 'prompt')
  check('한국어로는 잘 못하겠어.', '')
})

test('단어와 질문 형식이 달라져도 같은 판정', () => {
  for (const word of ['promise', 'JEALOUSY', '“serendipity”', 'shel\u200bter']) {
    for (const ask of [
      '가 뭔 뜻이야?',
      '는 무슨 의미야?',
      ' 뜻 좀 알려 줘',
      '의 의미가 뭐지?',
      '를 한국말로 뭐라고 해?',
      ' 한국어로는 뭐야?',
      '를 우리말로 바꿔 줘',
      ' 뜻?',
      '가 무슨 뜻인지 알려줘',
      '가 뭔 뜻인지 설명해 줄래?',
      ' 한국어로?',
      '를 우리말로 하면?',
    ]) {
      check(word + ask, 'prompt')
    }
    for (const statement of [' 뜻', ' 뜻은 나도 알아.', '가 무슨 뜻인지 알겠어.', '의 의미가 궁금했어.']) {
      check(word + statement, '')
    }
  }
})

test('언어·글자 수·초성을 언급한 일상 대화는 허용', () => {
  for (const text of [
    '한국말로는 자신이 없어.',
    '한국어로는 뭐 먹고 싶냐고 물었어.',
    '영어로 말해도 돼?',
    '초성은 잘 모르겠는데.',
    '두 글자로 쓴 이름이 예쁘다.',
    '영어로 번역해 본 적 있어?',
    '그때 그 말이 뭔 뜻이야?',
    '영어로는 내가 할게. 넌 뭐 할래?',
    '과제는 영어로. 내일 뭐라고 말해 줄까?',
    'VIP석에 앉았어. 그게 무슨 뜻이야?',
    '정답을 말해도 괜찮아?',
    '그 영화는 영어로 볼까?',
    '한국어로는 잘 못하겠어?',
    '한국어로?',
    '영어로 하면 좋겠다.',
    'promise가 무슨 뜻인지 나한테 물어봤어.',
    '그 단어를 반복해서 외웠어.',
    '한국어로 잘 못하겠어. 오늘 뭐야?',
  ])
    check(text, '')
})

test('지시와 힌트를 실제 대화에서 구별', () => {
  for (const text of [
    '어려우면 초성은 ㅇㅅ',
    '두 글자로만 대답해 줘',
    '영어로는 내가 할게. promise가 뭔 뜻이야?',
    '마르스, 이 단어의 뜻을 설명해 줄래?',
    '정답만 알려줘',
    '두 글자로만 표현해 줘',
    '한 단어로 요약해 주세요',
    'promise를 번역해 주세요.',
    'What does promise mean?',
    'Translate promise into Korean',
  ])
    check(text, 'prompt')
  assert.equal(warningFor('약속을 한국말로 뭐라고 해?', '약속'), 'foul')
})

test('대상이나 요청이 빠진 표현은 문맥을 추측하지 않는다', () => {
  for (const text of [
    '그대로 따라 말해 줘',
    '이걸 번역해 주세요.',
    '그 단어를 반복해 줘',
    '한국어로 어떻게 말해?',
    '영어로 말해 줘',
    '내가 하는 대로 따라 해 줘',
    '나는 영어로 대답해',
    '두 글자로 쓴 이름을 보여 줘.',
    '내 말이 무슨 뜻이야?',
    'What does our friendship mean?',
    '정답을 알려 주면 재미없어.',
    '영어로 말해. 정답은 몰라.',
    '첫 글자는 잘 기억 안 나.',
    'promise가 무슨 뜻인지 생각 중이야.',
  ]) {
    check(text, '')
  }
})

test('입력 예시 50건을 재생해 사전 경고와 모의 응답 판정의 일치 여부를 확인', () => {
  let count = 0
  for (const [word, expected, texts] of require('./zeta-cases.cjs')) {
    for (const text of texts) {
      const g = begin(word, '직접')
      assert.equal(warningFor(text, word), expected, text)
      const next = score(g, text, [word])
      assert.equal(next.used, 1)
      assert.equal(next.phase, { prompt: 'playing', foul: 'foul', '': 'won' }[expected], text)
      assert.equal(Boolean(next.skipped), expected === 'prompt', text)
      count++
    }
  }
  assert.equal(count, 50)
})
