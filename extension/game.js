// Plain JS shared by the Chrome isolated world, local preview and Node tests.
const SayGame = (() => {
  const limit = 5
  const decks = {
    쉬움: [
      [
        '약속',
        [
          '둘만의 다음 일정을 잡아 봐요.',
          '내일도 같은 시간에 만나자고 해 봐요.',
          '새끼손가락을 내밀고 도장까지 찍자고 해 봐요.',
          '잊지 않겠다는 표시를 부탁해 봐요.',
          '못 지키면 간식 내기를 걸어 봐요.',
        ],
      ],
      [
        '비밀',
        [
          '둘만 아는 일을 만들어 봐요.',
          '깜짝 파티 준비를 같이 해 봐요.',
          '남들에게 아직 말 못 한 이야기를 하나 꺼내 봐요.',
          '누가 물어보면 뭐라고 할지 물어봐요.',
          '입술에 손가락을 대고 문 쪽을 봐요.',
        ],
      ],
      [
        '잠깐',
        [
          '상대의 계획을 살짝 앞질러 봐요.',
          '상대가 말하기 전에 자리에서 일어나요.',
          '갑자기 뭔가를 결정하고 바로 실행하려고 해 봐요.',
          '덜 쓴 편지를 그 자리에서 읽으려 해 봐요.',
          '숫자를 세며 결정을 재촉해 봐요.',
        ],
      ],
      [
        '선물',
        [
          '기념일을 떠올려 봐요.',
          '등 뒤에 뭔가 숨기고 다가가요.',
          '리본으로 묶은 작은 상자를 슬쩍 내밀어 봐요.',
          '눈을 감고 손을 내밀게 해 봐요.',
          '오늘을 기억해 줬으면 한다고 말해요.',
        ],
      ],
    ],
    보통: [
      [
        '반칙',
        [
          '둘이서 간단한 내기를 걸어 봐요.',
          '한 번씩만 하기로 해 놓고 두 번 해 봐요.',
          '가위바위보에서 한 박자 늦게 내 봐요.',
          '상대가 심판이 되게 해 봐요.',
          '슬쩍 출발선을 옮겨 봐요.',
        ],
      ],
      [
        '질투',
        [
          '둘만의 특별한 습관을 떠올려 봐요.',
          '그 습관을 다른 친구와도 공유해 봐요.',
          '다른 사람과 놀이공원에 간다면 어떤 기분일지 물어봐요.',
          '둘만의 장소에 다른 사람을 데려가 봐요.',
          '왜 갑자기 표정이 바뀌었는지 물어봐요.',
        ],
      ],
      [
        '거짓말',
        [
          '그럴듯한 얘기에 허점을 남겨 봐요.',
          '안 먹었다고 하면서 입가에 크림을 묻혀요.',
          '어제 달에 다녀왔다고 진지하게 주장해 봐요.',
          '앞뒤가 다른 알리바이를 대 봐요.',
          '증거를 들킨 뒤에도 시치미를 떼 봐요.',
        ],
      ],
      [
        '치사해',
        [
          '둘이 하나를 나눠야 하는 상황을 만들어요.',
          '본인에게만 유리한 규칙을 정해 봐요.',
          '간식을 나눈다며 가장 큰 조각을 혼자 가져가 봐요.',
          '마지막 한 입을 줄 듯 말 듯 해 봐요.',
          '승자만 디저트를 먹자고 해 봐요.',
        ],
      ],
    ],
    어려움: [
      [
        '가지 마',
        [
          '헤어지는 장면을 만들어 봐요.',
          '작별 인사를 하고 문 앞에서 멈춰요.',
          '막차를 타러 가는 길에 한마디면 남겠다고 해 봐요.',
          '상대의 소매를 놓고 뒤돌아 봐요.',
          '붙잡을 기회를 한 번 더 줘 봐요.',
        ],
      ],
      [
        '귀여워',
        [
          '진지한 표정과 작은 실수를 섞어 봐요.',
          '위엄을 뽐내려다 소매에 손이 가려져요.',
          '상대를 꼭 닮은 작은 인형으로 애교를 부려 봐요.',
          '작은 동물이 내 행동을 따라 하게 해 봐요.',
          '칭찬을 듣고도 애써 멋있는 척해 봐요.',
        ],
      ],
      [
        '보고 싶었어',
        [
          '긴 공백 뒤에 다시 만나 봐요.',
          '오래된 사진을 꺼내 상대에게 보여줘요.',
          '오랜만에 만난 것처럼 그동안 어땠는지 물어봐요.',
          '헤어진 동안 쓴 편지를 내밀어 봐요.',
          '다시 만나면 제일 먼저 하고 싶던 말을 물어봐요.',
        ],
      ],
      [
        '딱 한 번만',
        [
          '상대가 해 보고 싶어 할 놀이를 꺼내요.',
          '기회를 다 썼다며 슬쩍 정리해 봐요.',
          '상대가 무척 갖고 싶어 하는 걸 빌려줄까 말까 고민해 봐요.',
          '이번만 특별히 허락할까 고민해 봐요.',
          '다음 기회가 한참 뒤라고 알려줘요.',
        ],
      ],
    ],
  }

  function normalize(text) {
    return text
      .normalize('NFC')
      .replace(/[\s\u200b-\u200d\ufeff]/gu, '')
      .toLowerCase()
  }
  // Keep word boundaries intact. Only allow whitespace *between* target characters.
  function contains(text, target) {
    const needle = normalize(target)
    if (!needle) return false
    const source = text
      .normalize('NFC')
      .toLowerCase()
      .replace(/[\u200b-\u200d\ufeff]/gu, '')
    const literal = Array.from(needle, (c) => c.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')).join('[ \\t]*')
    const start = /^[\p{L}\p{N}]/u.test(needle) ? '(?<![\\p{L}\\p{N}])' : ''
    if (needle === '가지마') {
      return /(?<![가-힣])가\s*지\s*(?:마(?:세요|요|라|라고|시오)?|말아(?:\s*줘(?:요)?)?)(?![가-힣])/u.test(
        source
      )
    }
    return new RegExp(start + literal, 'u').test(source)
  }
  // Only explicit clues, answer constraints and word lookups can exclude a turn.
  // Require one requested action immediately after the answer constraint.
  const answerRequest =
    /(?:(?:정답|목표어)(?:을|를|만)?|(?:한|두|세|네|[1-9])\s*(?:글자|음절|단어)로만?)\s*(?:좀\s*)?[가-힣]+\s*(?:줘요?|주세요|줄래요?|봐요?)$/u
  const sourceWord = /(?:[a-z]{2,40}|단어|어휘)(?:의|은|는|이|가|을|를)?$/u
  const lookup =
    /(?:(뭔|무슨|어떤)?(?:뜻|의미)(?:이?야|인지|[이가을를은는])?|(?:한국어|한국말|우리말|한글|영어)로(?:는|하면|번역)?|번역)$/u
  const request =
    /(?:뭐(?:야|지|니|예요|라(?:고)?(?:해|하지|불러))?|무엇인가요|(?:알려|말해|설명해|바꿔|해)(?:줘요?|주세요|줄래요?|봐요?))$/u

  function asksForWord(part) {
    const text = part.normalize('NFC').replace(/["'‘’“”\x60:：\u200b-\u200d\ufeff]/gu, '')
    if (/초성(?:은|이)?[ㄱ-ㅎ]{2,}(?:이야|야)?[?？]?$/u.test(normalize(text))) return true
    if (/^\s*(?:what does \w+ mean|translate \w+ into korean)\s*[?？]?$/iu.test(text)) return true

    const plain = text.replace(/[^a-z0-9가-힣]+$/iu, '')
    if (answerRequest.test(plain)) return true

    // Read from the end so a statement elsewhere cannot supply the request.
    const phrase = normalize(plain)
    const ask = phrase.match(request)
    const topic = ask ? phrase.slice(0, ask.index).replace(/좀$/u, '') : phrase

    const query = topic.match(lookup)
    if (!query || !sourceWord.test(topic.slice(0, query.index))) return false
    // "X 뜻을 알려줘", "X가 뭔 뜻이야" and "X 뜻?" have different question markers.
    return Boolean(ask || query[1] || /[?？]/u.test(text))
  }
  function isPrompt(text) {
    return text.split(/[.!。\n！;]+|(?<=[?？])/u).some(asksForWord)
  }
  function warningFor(text, word) {
    if (contains(text, word)) return 'foul'
    return isPrompt(text) ? 'prompt' : ''
  }
  function begin(word, level, hints = [], speaker = '') {
    return { word, level, hints, speaker, used: 0, phase: 'playing' }
  }
  function hintFor(game, offset = 0) {
    const hints = game.hints.length
      ? game.hints
      : [
          '상대가 이 말을 할 만한 장면을 그려 봐요.',
          '질문 대신 짧은 행동으로 반응을 유도해 봐요.',
          '둘만 아는 기억을 꺼내 봐요.',
          '둘의 역할을 바꿔 봐요.',
          '아까 한 말을 다시 떠올리게 해 봐요.',
        ]
    return hints[(game.used + offset) % hints.length]
  }
  // Called only for a complete user + character pair, never a streaming fragment.
  function score(game, typed, dialogue) {
    if (game.phase !== 'playing') return game
    const used = game.used + 1
    const warning = warningFor(typed, game.word)
    if (warning === 'foul') return { ...game, used, phase: 'foul' }
    const miss = { ...game, used, skipped: warning === 'prompt', phase: used >= limit ? 'lost' : 'playing' }
    if (miss.skipped) return miss
    let ambiguous
    for (const line of dialogue) {
      const { text, speaker } = typeof line === 'string' ? { text: line, speaker: '' } : line
      if (!contains(text, game.word)) continue
      if (game.speaker && !speaker) {
        ambiguous ??= text
        continue
      }
      if (game.speaker && game.speaker !== speaker) continue
      return { ...game, used, skipped: false, phase: 'won', quote: text, speaker }
    }
    // A named hit takes precedence over an unidentified match in the same reply.
    if (ambiguous) return { ...miss, phase: 'review', quote: ambiguous }
    return miss
  }
  function confirmSpeaker(game, yes) {
    if (game.phase !== 'review') return game
    if (yes) return { ...game, phase: 'won', manual: true }
    const { quote, ...rest } = game
    return { ...rest, phase: game.used >= limit ? 'lost' : 'playing' }
  }
  return { limit, decks, normalize, contains, begin, score, confirmSpeaker, hintFor, warningFor }
})()

if (typeof module !== 'undefined') module.exports = SayGame
