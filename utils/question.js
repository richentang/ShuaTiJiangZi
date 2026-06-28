const storage = require('./storage')

const QUESTION_TYPES = {
  SINGLE: 'single',
  MULTIPLE: 'multiple',
  JUDGE: 'judge',
  FILL: 'fill',
  ESSAY: 'essay'
}

const TYPE_TEXT = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  fill: '填空题',
  essay: '问答题'
}

const MOJIBAKE_MARKERS = /[�锟閿鍒璇鏆鏀瑙瀵绛鐧鎴缁闂浠绯娉诲]/;
const MOJIBAKE_REPLACEMENTS = [
  ['鍒锋彁', '刷题'],
  ['棰樺簱', '题库'],
  ['棰樼洰', '题目'],
  ['鍗曢€夐', '单选题'],
  ['澶氶€夐', '多选题'],
  ['鍒ゆ柇棰', '判断题'],
  ['濉┖棰', '填空题'],
  ['绠€绛旈', '简答题'],
  ['閿欓', '错题'],
  ['鏀惰棌', '收藏'],
  ['姝ｇ‘', '正确'],
  ['閿欒', '错误'],
  ['鏈綔绛', '未作答'],
  ['鏆傛棤', '暂无'],
  ['璇峰厛', '请先'],
  ['鍙傝€冪瓟妗', '参考答案'],
  ['瑙ｆ瀽', '解析'],
  ['鍏抽敭璇', '关键词'],
  ['缁冧範', '练习'],
  ['瀹屾垚', '完成']
]

const SECTION_RULES = [
  { kind: 'choice', label: '选择题', pattern: /^(选择题|单选题|多选题)$/ },
  { kind: 'judge', label: '判断题', pattern: /^(判断题)$/ },
  { kind: 'fill', label: '填空题', pattern: /^(填空题|完形填空|选词填空)$/ },
  { kind: 'term', label: '名词解释', pattern: /^(名词解释)$/ },
  { kind: 'essay', label: '简答题', pattern: /^(简答题|简述题|问答题|论述题|主观题)$/ },
  { kind: 'reading', label: '阅读题', pattern: /^(阅读题|案例分析题|材料题)$/ }
]

const ANSWER_KEYS = ['答案', '答', '参考答案', '正确答案']
const ANALYSIS_KEYS = ['解析', '分析', '参考解析']
const BANK_NAME_KEYS = ['题库', '题库名称', 'bank', 'name']
const BANK_DESC_KEYS = ['描述', '简介', 'description']

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function repairMojibakeText(value) {
  const text = String(value === undefined || value === null ? '' : value)

  if (!MOJIBAKE_MARKERS.test(text)) {
    return text
  }

  let repaired = text
  MOJIBAKE_REPLACEMENTS.forEach(function (entry) {
    repaired = repaired.split(entry[0]).join(entry[1])
  })

  return repaired
}

function normalizeLineBreaks(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
}

function createQuestionId() {
  return storage.createId('question')
}

function createBankId() {
  return storage.createId('bank')
}

function normalizeDocumentLine(line) {
  return trim(line)
    .replace(/\u00a0/g, ' ')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function normalizeBlankAnswer(value) {
  return trim(value).replace(/\s+/g, '').toLowerCase()
}

function normalizeOptionAnswer(value) {
  return trim(value).charAt(0).toUpperCase()
}

function normalizeJudgeAnswer(value) {
  const text = trim(value).toLowerCase()

  if (!text) {
    return ''
  }

  if (['正确', '对', '√', 'true', 't', 'yes', 'y', '1', 'v'].indexOf(text) > -1) {
    return '正确'
  }

  if (['错误', '错', '×', 'x', 'false', 'f', 'no', 'n', '0'].indexOf(text) > -1) {
    return '错误'
  }

  return ''
}

function getTypeText(type, typeLabel) {
  return trim(typeLabel) || TYPE_TEXT[type] || '题目'
}

function normalizeOptions(options) {
  if (!Array.isArray(options)) {
    return []
  }

  return options.map(function (option, index) {
    const value = trim(option)
    const key = String.fromCharCode(65 + index)

    if (!value) {
      return ''
    }

    if (/^[A-H][.．、)）]\s*/.test(value)) {
      return value.replace(/^([A-H])[.．、)）]\s*/, '$1. ')
    }

    return key + '. ' + value
  }).filter(Boolean)
}

function splitFillAliases(value) {
  return trim(value)
    .split(/[|/;,，；]+/)
    .map(trim)
    .filter(Boolean)
}

function splitBlankAnswers(value) {
  if (Array.isArray(value)) {
    return value.map(trim).filter(Boolean)
  }

  return trim(value)
    .split(/[\n,，;/；|]+/)
    .map(trim)
    .filter(Boolean)
}

function extractOptionLetters(value) {
  const text = trim(value).toUpperCase()
  if (!text) {
    return []
  }

  const letters = text.match(/[A-H]/g) || []
  const unique = []

  letters.forEach(function (letter) {
    if (unique.indexOf(letter) === -1) {
      unique.push(letter)
    }
  })

  return unique
}

function buildAnswerText(answer, type, question) {
  if (trim(question && question.answerText)) {
    return trim(question.answerText)
  }

  if (Array.isArray(answer)) {
    if (type === QUESTION_TYPES.MULTIPLE) {
      return answer.join('、')
    }

    if (type === QUESTION_TYPES.FILL) {
      return answer.join((question && question.blankCount) > 1 ? ' | ' : ' / ')
    }

    return answer.join(' / ')
  }

  return trim(answer)
}

function formatAnswerForDisplay(question) {
  const answer = question && question.answer

  if (Array.isArray(answer)) {
    if (question && question.type === QUESTION_TYPES.MULTIPLE) {
      return answer.join('、')
    }

    if (question && question.type === QUESTION_TYPES.FILL && Number(question.blankCount || 0) > 1) {
      return answer.join(' | ')
    }

    return answer.join(' / ')
  }

  return trim(answer)
}

function buildOptionAnswerMap(question) {
  const optionList = decorateQuestion(question).optionList || []

  return optionList.reduce(function (result, option) {
    const key = trim(option.key).toUpperCase()
    const text = trim(option.text)

    if (key && text) {
      result[key] = key + '. ' + text
    }

    return result
  }, {})
}

function formatAnswerWithOptions(question, answerOverride) {
  if (!question) {
    return ''
  }

  const answer = answerOverride === undefined ? question.answer : answerOverride

  if (question.type === QUESTION_TYPES.JUDGE) {
    return normalizeJudgeAnswer(answer) || formatAnswerForDisplay(Object.assign({}, question, {
      answer: answer
    }))
  }

  if (question.type !== QUESTION_TYPES.SINGLE && question.type !== QUESTION_TYPES.MULTIPLE) {
    return formatAnswerForDisplay(Object.assign({}, question, {
      answer: answer
    }))
  }

  const optionAnswerMap = buildOptionAnswerMap(question)
  const letters = Array.isArray(answer)
    ? answer.map(normalizeOptionAnswer).filter(Boolean)
    : extractOptionLetters(answer)

  if (!letters.length) {
    return formatAnswerForDisplay(Object.assign({}, question, {
      answer: answer
    }))
  }

  return letters.map(function (letter) {
    return optionAnswerMap[letter] || letter
  }).join('；')
}

function formatUserAnswerForStorage(userAnswer) {
  if (Array.isArray(userAnswer)) {
    return userAnswer.join('、')
  }

  return trim(userAnswer)
}

function normalizeAnswer(answer, type, question) {
  if (type === QUESTION_TYPES.SINGLE) {
    return normalizeOptionAnswer(answer)
  }

  if (type === QUESTION_TYPES.MULTIPLE) {
    return Array.isArray(answer) ? answer.map(normalizeOptionAnswer).filter(Boolean) : extractOptionLetters(answer)
  }

  if (type === QUESTION_TYPES.JUDGE) {
    return normalizeJudgeAnswer(answer)
  }

  if (type === QUESTION_TYPES.FILL) {
    if (Array.isArray(answer)) {
      return answer.map(trim).filter(Boolean)
    }

    const value = trim(answer)
    if (!value) {
      return []
    }

    if (Number(question && question.blankCount) > 1) {
      return splitBlankAnswers(value)
    }

    const aliases = splitFillAliases(value)
    return aliases.length > 1 ? aliases : [value]
  }

  return trim(answer)
}

function inferQuestionType(question) {
  if (question.type) {
    return question.type
  }

  if (Array.isArray(question.options) && question.options.length > 0) {
    const letters = extractOptionLetters(question.answerText || question.answer)
    return letters.length > 1 ? QUESTION_TYPES.MULTIPLE : QUESTION_TYPES.SINGLE
  }

  if (Number(question.blankCount || 0) > 0 || Array.isArray(question.answer)) {
    return QUESTION_TYPES.FILL
  }

  if (normalizeJudgeAnswer(question.answerText || question.answer)) {
    return QUESTION_TYPES.JUDGE
  }

  return QUESTION_TYPES.ESSAY
}

function normalizeQuestion(rawQuestion, bankId, index) {
  const timestamp = Date.now()
  const type = rawQuestion.type || inferQuestionType(rawQuestion)
  const answer = normalizeAnswer(rawQuestion.answer, type, rawQuestion)
  const blankCount = Number(rawQuestion.blankCount || (type === QUESTION_TYPES.FILL && Array.isArray(answer) ? answer.length : 0))
  const analysis = trim(rawQuestion.analysis)
  const analysisSource = analysis
    ? (rawQuestion.analysisSource === 'ai' ? 'ai' : 'manual')
    : ''

  return {
    id: rawQuestion.id || createQuestionId(),
    bankId: bankId || rawQuestion.bankId || '',
    type: type,
    typeLabel: trim(rawQuestion.typeLabel) || TYPE_TEXT[type] || '题目',
    title: trim(rawQuestion.title || rawQuestion.question),
    options: type === QUESTION_TYPES.SINGLE || type === QUESTION_TYPES.MULTIPLE
      ? normalizeOptions(rawQuestion.options)
      : [],
    answer: answer,
    answerText: buildAnswerText(answer, type, Object.assign({}, rawQuestion, {
      blankCount: blankCount
    })),
    analysis: analysis,
    analysisSource: analysisSource,
    difficulty: rawQuestion.difficulty || 'normal',
    tags: Array.isArray(rawQuestion.tags) ? rawQuestion.tags : [],
    materialLabel: trim(rawQuestion.materialLabel),
    materialTitle: trim(rawQuestion.materialTitle),
    materialContent: trim(rawQuestion.materialContent),
    blankCount: blankCount,
    answerOrdered: !!rawQuestion.answerOrdered,
    caseSensitive: !!rawQuestion.caseSensitive,
    createdAt: rawQuestion.createdAt || timestamp,
    sort: rawQuestion.sort === undefined ? index : rawQuestion.sort
  }
}

function normalizeBank(rawBank) {
  const timestamp = Date.now()

  return {
    id: rawBank.id || createBankId(),
    name: trim(rawBank.name) || '未命名题库',
    description: trim(rawBank.description),
    createdAt: rawBank.createdAt || timestamp,
    updatedAt: timestamp,
    questionCount: rawBank.questionCount || 0,
    importMode: rawBank.importMode || '',
    aiCompletionStatus: rawBank.aiCompletionStatus || '',
    aiCompletionMissingCount: Number(rawBank.aiCompletionMissingCount) || 0,
    aiCompletionUpdatedAt: rawBank.aiCompletionUpdatedAt || 0,
    aiCompletionCompletedAt: rawBank.aiCompletionCompletedAt || 0,
    aiCompletionError: rawBank.aiCompletionError || ''
  }
}

function escapeRegExp(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseMetaLine(line, keys) {
  const pattern = keys.map(escapeRegExp).join('|')
  const match = trim(line).match(new RegExp('^(?:' + pattern + ')\\s*[:：]?\\s*(.*)$', 'i'))
  return match ? trim(match[1]) : null
}

function stripLeadingIndex(line) {
  return trim(line).replace(/^(?:\d+|[Qq]\d+)\s*[.．、:：)）]\s*/, '')
}

function cleanQuestionTitle(line) {
  return stripLeadingIndex(line).replace(/^题目\s*[:：]?\s*/, '')
}

function normalizeSectionName(line) {
  return trim(line)
    .replace(/^[一二三四五六七八九十百千万0-9]+[\s、.．:：)）]*/, '')
    .replace(/[（(][^()（）]*(?:每题|共)\s*\d+[^()（）]*[）)]/g, '')
    .replace(/[：:]+$/, '')
    .replace(/\s+/g, '')
}

function normalizeSectionToken(line) {
  return trim(line)
    .replace(/^[\dA-Za-z\u4e00-\u9fa5]+[\s、,，.．:：;；()（）_-]*/, '')
    .replace(/[\s、,，.．:：;；()（）_-]+$/g, '')
    .replace(/\s+/g, '')
}

function hasSectionKeyword(text, keywords) {
  const value = normalizeSectionToken(text)

  return keywords.some(function (keyword) {
    return value === keyword || value.indexOf(keyword) > -1
  })
}

function resolveSection(line) {
  const text = normalizeSectionName(line)

  const exactMatch = SECTION_RULES.find(function (rule) {
    return rule.pattern.test(text)
  })

  if (exactMatch) {
    return exactMatch
  }

  if (hasSectionKeyword(line, ['单选题', '多选题', '选择题'])) {
    return { kind: 'choice', label: '选择题' }
  }

  if (hasSectionKeyword(line, ['判断题'])) {
    return { kind: 'judge', label: '判断题' }
  }

  if (hasSectionKeyword(line, ['填空题', '完形填空', '选词填空'])) {
    return { kind: 'fill', label: '填空题' }
  }

  if (hasSectionKeyword(line, ['名词解释'])) {
    return { kind: 'term', label: '名词解释' }
  }

  if (hasSectionKeyword(line, ['简答题', '简述题', '问答题', '论述题', '主观题'])) {
    return { kind: 'essay', label: '简答题' }
  }

  if (hasSectionKeyword(line, ['阅读题', '案例分析题', '材料题'])) {
    return { kind: 'reading', label: '阅读题' }
  }

  return null
}

function isQuestionLine(line) {
  return /^(?:\d+|[Qq]\d+)\s*[.．、:：)）]\s*/.test(trim(line))
}

function parseOptionLine(line) {
  const match = trim(line).match(/^([A-Ha-h])[.．、)）]\s*(.+)$/)
  if (!match) {
    return null
  }

  return match[1].toUpperCase() + '. ' + trim(match[2])
}

function extractInlineAnswerValue(text) {
  const value = trim(text)
  const markers = ['答案', '答']

  for (let i = 0; i < markers.length; i += 1) {
    const marker = markers[i]
    const index = value.indexOf(marker)

    if (index === -1) {
      continue
    }

    const content = trim(value.slice(0, index))
    const answer = trim(value.slice(index + marker.length).replace(/^[:：]\s*/, ''))

    if (answer) {
      return {
        content: content,
        answer: answer
      }
    }
  }

  return {
    content: value,
    answer: ''
  }
}

function parseOptionWithAnswer(line) {
  const text = trim(line)
  const optionMatch = text.match(/^([A-Ha-h])[.．、)）]\s*(.+)$/)
  if (!optionMatch) {
    return null
  }

  const result = extractInlineAnswerValue(optionMatch[2])

  return {
    option: optionMatch[1].toUpperCase() + '. ' + trim(result.content),
    answer: trim(result.answer)
  }
}

function splitInlineChoiceAnswer(title) {
  let nextTitle = trim(title)
  let answer = ''

  const bracketMatch = nextTitle.match(/[（(]\s*([A-H]{1,8})\s*[)）]\s*$/i)
  if (bracketMatch) {
    answer = bracketMatch[1].toUpperCase()
    nextTitle = trim(nextTitle.slice(0, nextTitle.length - bracketMatch[0].length))
  } else {
    const answerMatch = nextTitle.match(/(?:答案|答)\s*[:：]?\s*([A-H]{1,8})\s*$/i)
    if (answerMatch) {
      answer = answerMatch[1].toUpperCase()
      nextTitle = trim(nextTitle.replace(answerMatch[0], ''))
    }
  }

  return {
    title: nextTitle,
    answer: answer
  }
}

function splitInlineJudgeAnswer(title) {
  let nextTitle = trim(title)
  let answer = ''

  const bracketMatch = nextTitle.match(/[（(]\s*(正确|错误|对|错|√|×|v|x|true|false|t|f)\s*[)）]\s*$/i)
  if (bracketMatch) {
    answer = normalizeJudgeAnswer(bracketMatch[1])
    nextTitle = trim(nextTitle.slice(0, nextTitle.length - bracketMatch[0].length))
  }

  return {
    title: nextTitle,
    answer: answer
  }
}

function hasInlineJudgeAnswer(line) {
  return !!splitInlineJudgeAnswer(cleanQuestionTitle(line)).answer
}

function splitInlineFillAnswers(title) {
  const placeholderMatches = trim(title).match(/[（(]\s*[)）]/g) || []
  const answers = []
  const nextTitle = trim(title).replace(/[（(]([^()（）]{1,80})[)）]/g, function (whole, inner) {
    const value = trim(inner)
    if (!value || /^(?:每题|共)\s*\d+|每题|共\d+|分/.test(value)) {
      return whole
    }

    answers.push(value)
    return '____'
  })

  return {
    title: trim(nextTitle),
    answers: answers,
    placeholderCount: Math.max(answers.length, placeholderMatches.length)
  }
}

function splitInlineTermAnswer(title) {
  const colonMatch = trim(title).match(/^(.+?)\s*[:：]\s*(.+)$/)
  if (colonMatch) {
    return {
      title: trim(colonMatch[1]),
      answer: trim(colonMatch[2])
    }
  }

  const bracketMatch = trim(title).match(/^(.+?)[（(]\s*(.+?)\s*[)）]\s*$/)
  if (bracketMatch) {
    return {
      title: trim(bracketMatch[1]),
      answer: trim(bracketMatch[2])
    }
  }

  return {
    title: trim(title),
    answer: ''
  }
}

function prepareQuestionTitle(section, rawTitle) {
  let title = cleanQuestionTitle(rawTitle)
  const inlineAnswers = []

  if (!section) {
    return {
      title: title,
      inlineAnswers: inlineAnswers
    }
  }

  if (section.kind === 'choice') {
    const result = splitInlineChoiceAnswer(title)
    title = result.title
    if (result.answer) {
      inlineAnswers.push(result.answer)
    }
  } else if (section.kind === 'judge') {
    const result = splitInlineJudgeAnswer(title)
    title = result.title
    if (result.answer) {
      inlineAnswers.push(result.answer)
    }
  } else if (section.kind === 'fill') {
    const result = splitInlineFillAnswers(title)
    title = result.title
    inlineAnswers.push.apply(inlineAnswers, result.answers)
  } else if (section.kind === 'term') {
    const result = splitInlineTermAnswer(title)
    title = result.title
    if (result.answer) {
      inlineAnswers.push(result.answer)
    }
  }

  return {
    title: title,
    inlineAnswers: inlineAnswers
  }
}

function splitTitleAnswerStart(title) {
  const match = trim(title).match(/^([\s\S]*?)(?:答案|答)\s*[:：]\s*([\s\S]*)$/)
  if (!match) {
    return {
      title: trim(title),
      answer: null
    }
  }

  return {
    title: trim(match[1]),
    answer: trim(match[2])
  }
}

function createQuestionBlock(section, rawTitle) {
  const prepared = prepareQuestionTitle(section, rawTitle)
  const answerStart = splitTitleAnswerStart(prepared.title)

  return {
    section: section,
    titleLines: answerStart.title ? [answerStart.title] : [],
    options: [],
    answerLines: answerStart.answer ? [answerStart.answer] : [],
    analysisLines: [],
    inlineAnswers: prepared.inlineAnswers,
    capture: answerStart.answer !== null ? 'answer' : ''
  }
}

function buildQuestionFromBlock(block, index) {
  const section = block.section || null
  const title = trim(block.titleLines.join('\n'))
  const answerText = trim(block.answerLines.join('\n'))
  const analysisText = trim(block.analysisLines.join('\n'))
  const inlineAnswerText = trim(block.inlineAnswers.join('\n'))
  const raw = {
    id: createQuestionId(),
    title: title,
    typeLabel: section ? section.label : '',
    options: block.options.slice(),
    answer: '',
    answerText: '',
    analysis: analysisText,
    difficulty: 'normal',
    tags: [],
    blankCount: 0,
    sort: index
  }

  if (section && section.kind === 'choice') {
    const letters = extractOptionLetters(answerText || inlineAnswerText)
    raw.type = section.expectedType || (letters.length > 1 ? QUESTION_TYPES.MULTIPLE : QUESTION_TYPES.SINGLE)
    raw.answer = raw.type === QUESTION_TYPES.MULTIPLE ? letters : (letters[0] || '')
    raw.answerText = raw.type === QUESTION_TYPES.MULTIPLE ? letters.join('、') : (letters[0] || '')
  } else if (section && section.kind === 'judge') {
    raw.type = QUESTION_TYPES.JUDGE
    raw.answer = normalizeJudgeAnswer(answerText || inlineAnswerText)
    raw.answerText = raw.answer
  } else if (section && section.kind === 'fill') {
    const answers = block.inlineAnswers.length ? block.inlineAnswers.slice() : splitBlankAnswers(answerText)
    raw.type = QUESTION_TYPES.FILL
    raw.answer = answers
    raw.answerText = answers.join(' / ')
    raw.blankCount = answers.length
  } else {
    raw.type = QUESTION_TYPES.ESSAY
    raw.answer = answerText || inlineAnswerText
    raw.answerText = raw.answer
  }

  return normalizeQuestion(raw, '', index)
}

function isValidQuestion(question) {
  if (!trim(question && question.title)) {
    return false
  }

  if (question.type === QUESTION_TYPES.SINGLE) {
    return question.options.length >= 2
  }

  if (question.type === QUESTION_TYPES.MULTIPLE) {
    return question.options.length >= 2
  }

  if (question.type === QUESTION_TYPES.JUDGE) {
    return true
  }

  if (question.type === QUESTION_TYPES.FILL) {
    return (Array.isArray(question.answer) ? question.answer.length > 0 : !!trim(question.answer)) || Number(question.blankCount || 0) > 0
  }

  return true
}

function isImportCandidateQuestion(question) {
  if (isValidQuestion(question)) {
    return true
  }

  if (!trim(question && question.title)) {
    return false
  }

  if (question.type === QUESTION_TYPES.SINGLE || question.type === QUESTION_TYPES.MULTIPLE) {
    return Array.isArray(question.options) && question.options.length >= 2
  }

  return false
}

function splitChoiceCompoundLine(line) {
  const text = trim(line)
  const answerMatch = text.match(/答案\s*[:：]?/i)
  const answerIndex = answerMatch ? answerMatch.index : -1
  const mainText = answerIndex > -1 ? trim(text.slice(0, answerIndex)) : text
  const answerText = answerIndex > -1 ? trim(text.slice(answerIndex)) : ''
  const optionStarts = []
  const optionReg = /(^|\s)([A-H])[.．、)）](?=\s*\S)/g
  let match

  while ((match = optionReg.exec(mainText))) {
    optionStarts.push(match.index + match[1].length)
  }

  if (optionStarts.length < 2) {
    return null
  }

  const title = trim(mainText.slice(0, optionStarts[0]))
  if (!title) {
    return null
  }

  const segments = [title]

  optionStarts.forEach(function (start, index) {
    const end = index + 1 < optionStarts.length ? optionStarts[index + 1] : mainText.length
    segments.push(trim(mainText.slice(start, end)))
  })

  if (answerText) {
    segments.push(answerText)
  }

  return segments.filter(Boolean)
}

function splitCompoundOptionLine(line) {
  const text = trim(line)
  if (!/^[A-H][.．、)）]/i.test(text)) {
    return null
  }

  const answerMatch = text.match(/答案\s*[:：]?/i)
  const answerIndex = answerMatch ? answerMatch.index : -1
  const mainText = answerIndex > -1 ? trim(text.slice(0, answerIndex)) : text
  const answerText = answerIndex > -1 ? trim(text.slice(answerIndex)) : ''
  const optionStarts = []
  const optionReg = /(^|\s)([A-H])[.．、)）](?=\s*\S)/g
  let match

  while ((match = optionReg.exec(mainText))) {
    optionStarts.push(match.index + match[1].length)
  }

  if (optionStarts.length < 2) {
    return null
  }

  const segments = []

  optionStarts.forEach(function (start, index) {
    const end = index + 1 < optionStarts.length ? optionStarts[index + 1] : mainText.length
    segments.push(trim(mainText.slice(start, end)))
  })

  if (answerText) {
    segments.push(answerText)
  }

  return segments.filter(Boolean)
}

function splitChoiceTitleAndFirstOption(line) {
  const text = trim(line)
  const optionReg = /(^|\s)([A-H])[.．、)）](?=\s*\S)/g
  const match = optionReg.exec(text)

  if (!match) {
    return null
  }

  const start = match.index + match[1].length
  if (start === 0) {
    return null
  }

  const title = trim(text.slice(0, start))
  const optionText = trim(text.slice(start))

  if (!title || !optionText) {
    return null
  }

  return [title, optionText]
}

function expandCompoundLine(line) {
  const text = normalizeDocumentLine(line)
  if (!text) {
    return []
  }

  if (/^-{3,}$/.test(text)) {
    return [text]
  }

  if (resolveSection(text)) {
    return [text]
  }

  const choiceSegments = splitChoiceCompoundLine(text)
  if (choiceSegments) {
    return choiceSegments
  }

  const compoundOptionSegments = splitCompoundOptionLine(text)
  if (compoundOptionSegments) {
    return compoundOptionSegments
  }

  const firstOptionSegments = splitChoiceTitleAndFirstOption(text)
  if (firstOptionSegments) {
    return firstOptionSegments
  }

  return [text]
}

function tokenizeLines(text) {
  const lines = normalizeLineBreaks(text).split('\n')
  const tokens = []

  lines.forEach(function (line) {
    expandCompoundLine(line).forEach(function (segment) {
      if (segment) {
        tokens.push(segment)
      }
    })
  })

  return tokens
}

function shouldStartQuestionWithoutNumber(section, line) {
  if (!section) {
    return false
  }

  if (parseOptionLine(line)) {
    return false
  }

  if (parseMetaLine(line, ANSWER_KEYS) !== null || parseMetaLine(line, ANALYSIS_KEYS) !== null) {
    return false
  }

  if (resolveSection(line)) {
    return false
  }

  if (section.kind === 'judge') {
    return hasInlineJudgeAnswer(line)
  }

  return true
}

function isFillQuestionTitleLine(line) {
  if (!trim(line)) {
    return false
  }

  if (parseMetaLine(line, ANSWER_KEYS) !== null || parseMetaLine(line, ANALYSIS_KEYS) !== null) {
    return false
  }

  if (resolveSection(line) || resolveTemplateSection(line)) {
    return false
  }

  const fillInfo = splitInlineFillAnswers(cleanQuestionTitle(line))
  return fillInfo.answers.length > 0 || fillInfo.placeholderCount > 0 || /_{2,}/.test(line)
}

function shouldAutoCloseQuestion(section, block, line) {
  if (!section || !block) {
    return false
  }

  if (isQuestionLine(line)) {
    return true
  }

  if (section.kind === 'choice') {
    if (parseOptionLine(line)) {
      return false
    }

    if (parseMetaLine(line, ANSWER_KEYS) !== null || parseMetaLine(line, ANALYSIS_KEYS) !== null) {
      return false
    }

    return block.options.length > 0 && (block.answerLines.length > 0 || block.inlineAnswers.length > 0)
  }

  if (section.kind === 'fill') {
    if (!isFillQuestionTitleLine(line)) {
      return false
    }

    return block.inlineAnswers.length > 0 || block.answerLines.length > 0 || block.analysisLines.length > 0
  }

  if (section.kind === 'judge') {
    return hasInlineJudgeAnswer(line) && (block.inlineAnswers.length > 0 || block.answerLines.length > 0)
  }

  return false
}

function appendImplicitChoiceOption(block, line) {
  if (!block || !block.options.length) {
    return false
  }

  if (block.options.length >= 4) {
    return false
  }

  const text = trim(line)
  if (!text || text.length > 40) {
    return false
  }

  const optionKey = String.fromCharCode(65 + block.options.length)
  block.options.push(optionKey + '. ' + text)
  return true
}

function fallbackParseLooseQuestions(text) {
  const lines = tokenizeLines(text)
  const questions = []
  let currentQuestion = null

  function pushCurrentQuestion() {
    if (!currentQuestion) {
      return
    }

    const answerText = trim(currentQuestion.answerLines.join('\n'))
    const rawTitle = trim(currentQuestion.titleLines.join('\n'))
    const fillInfo = splitInlineFillAnswers(rawTitle)
    const blankAnswers = fillInfo.answers.length ? fillInfo.answers : (answerText ? splitBlankAnswers(answerText) : [])
    let detectedType = currentQuestion.options.length ? QUESTION_TYPES.SINGLE : QUESTION_TYPES.ESSAY
    let detectedAnswer = currentQuestion.options.length ? extractOptionLetters(answerText) : answerText
    let detectedTypeLabel = currentQuestion.options.length ? '选择题' : '问答题'
    let detectedBlankCount = 0

    if (!currentQuestion.options.length) {
      if (blankAnswers.length || fillInfo.placeholderCount > 0 || /_{2,}/.test(rawTitle)) {
        detectedType = QUESTION_TYPES.FILL
        detectedAnswer = blankAnswers
        detectedTypeLabel = '填空题'
        detectedBlankCount = blankAnswers.length || fillInfo.placeholderCount
      } else if (normalizeJudgeAnswer(answerText)) {
        detectedType = QUESTION_TYPES.JUDGE
        detectedAnswer = normalizeJudgeAnswer(answerText)
        detectedTypeLabel = '判断题'
      }
    }

    const question = normalizeQuestion({
      id: createQuestionId(),
      title: detectedType === QUESTION_TYPES.FILL ? fillInfo.title : rawTitle,
      options: currentQuestion.options.slice(),
      answer: detectedAnswer,
      answerText: answerText,
      analysis: trim(currentQuestion.analysisLines.join('\n')),
      type: detectedType,
      typeLabel: detectedTypeLabel,
      blankCount: detectedBlankCount,
      sort: questions.length
    }, '', questions.length)

    if (isValidQuestion(question)) {
      questions.push(question)
    }

    currentQuestion = null
  }

  lines.forEach(function (line) {
    if (isQuestionLine(line)) {
      pushCurrentQuestion()
      currentQuestion = {
        titleLines: [cleanQuestionTitle(line)],
        options: [],
        answerLines: [],
        analysisLines: [],
        capture: ''
      }
      return
    }

    if (!currentQuestion) {
      currentQuestion = {
        titleLines: [line],
        options: [],
        answerLines: [],
        analysisLines: [],
        capture: ''
      }
      return
    }

    const optionInfo = parseOptionWithAnswer(line)
    if (optionInfo) {
      currentQuestion.options.push(optionInfo.option)
      currentQuestion.capture = ''
      if (optionInfo.answer) {
        currentQuestion.answerLines = [optionInfo.answer]
        currentQuestion.capture = 'answer'
      }
      return
    }

    const answer = parseMetaLine(line, ANSWER_KEYS)
    if (answer !== null) {
      currentQuestion.answerLines = answer ? [answer] : []
      currentQuestion.capture = 'answer'
      return
    }

    const analysis = parseMetaLine(line, ANALYSIS_KEYS)
    if (analysis !== null) {
      currentQuestion.analysisLines = analysis ? [analysis] : []
      currentQuestion.capture = 'analysis'
      return
    }

    if (currentQuestion.capture === 'answer') {
      currentQuestion.answerLines.push(line)
      return
    }

    if (currentQuestion.capture === 'analysis') {
      currentQuestion.analysisLines.push(line)
      return
    }

    if (currentQuestion.options.length && appendImplicitChoiceOption(currentQuestion, line)) {
      return
    }

    currentQuestion.titleLines.push(line)
  })

  pushCurrentQuestion()

  return questions
}

function normalizeTemplateSectionName(line) {
  return trim(line)
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[一二三四五六七八九十0-9]+[.、]\s*/, '')
    .replace(/[（(][^()（）]*[）)]/g, '')
    .replace(/\s+/g, '')
}

function resolveTemplateSection(line) {
  const text = normalizeTemplateSectionName(line)

  if (!text) {
    return null
  }

  if (text === '选择题' || text === '单选题' || text === '多选题') {
    return {
      kind: 'choice',
      label: '选择题',
      expectedType: text === '多选题' ? QUESTION_TYPES.MULTIPLE : (text === '单选题' ? QUESTION_TYPES.SINGLE : '')
    }
  }

  if (text === '判断题') {
    return { kind: 'judge', label: '判断题' }
  }

  if (text === '填空题' || text === '完型' || text === '十五选十') {
    return { kind: 'fill', label: text === '完型' ? '完型' : (text === '十五选十' ? '十五选十' : '填空题') }
  }

  if (text === '名词解释') {
    return { kind: 'term', label: '名词解释' }
  }

  if (text === '简答题' || text === '论述题' || text === '简答题/论述题') {
    return { kind: 'essay', label: '简答题' }
  }

  if (text === '阅读题') {
    return { kind: 'reading', label: '阅读题' }
  }

  if (hasSectionKeyword(line, ['单选题', '多选题', '选择题'])) {
    return {
      kind: 'choice',
      label: '选择题',
      expectedType: hasSectionKeyword(line, ['多选题']) ? QUESTION_TYPES.MULTIPLE : (hasSectionKeyword(line, ['单选题']) ? QUESTION_TYPES.SINGLE : '')
    }
  }

  if (hasSectionKeyword(line, ['判断题'])) {
    return { kind: 'judge', label: '判断题' }
  }

  if (hasSectionKeyword(line, ['填空题', '完形填空', '选词填空'])) {
    return { kind: 'fill', label: '填空题' }
  }

  if (hasSectionKeyword(line, ['名词解释'])) {
    return { kind: 'term', label: '名词解释' }
  }

  if (hasSectionKeyword(line, ['简答题', '简述题', '论述题', '问答题', '主观题'])) {
    return { kind: 'essay', label: '简答题' }
  }

  if (hasSectionKeyword(line, ['阅读题', '案例分析题', '材料题'])) {
    return { kind: 'reading', label: '阅读题' }
  }

  return null
}

function isTemplateNoteLine(line) {
  const text = trim(line)
  return /^ps[：:]/i.test(text) || /^说明[：:]/.test(text)
}

function isReadingMarkerLine(line) {
  return /^阅读[（(][^()（）]+[）)]$/.test(trim(line))
}

function appendToLastOption(block, line) {
  if (!block || !block.options.length) {
    return false
  }

  const text = trim(line)
  if (!text) {
    return false
  }

  block.options[block.options.length - 1] += text
  return true
}

function buildQuestionFromTemplateBlock(block, index) {
  const question = buildQuestionFromBlock(block, index)
  return Object.assign({}, question, {
    materialTitle: trim(block.materialTitle),
    materialContent: trim(block.materialContent)
  })
}

function isAnswerSectionTitle(line) {
  const text = normalizeTemplateSectionName(line)
  return text === '答案' || text === '参考答案'
}

function parseAnswerIndexLine(line) {
  const match = trim(line).match(/^(\d+)\s*[.．、:：)）]\s*([A-Ha-h]{1,8}|正确|错误|对|错|√|×|V|X)\s*$/i)

  if (!match) {
    return null
  }

  return {
    index: Number(match[1]) - 1,
    answer: match[2]
  }
}

function applyAnswerMapToQuestions(questions, answerMap) {
  if (!answerMap || !Object.keys(answerMap).length) {
    return questions
  }

  return questions.map(function (question, index) {
    const rawAnswer = answerMap[index]
    if (!rawAnswer) {
      return question
    }

    if (question.type === QUESTION_TYPES.SINGLE) {
      const letters = extractOptionLetters(rawAnswer)
      if (!letters.length) {
        return question
      }

      return normalizeQuestion(Object.assign({}, question, {
        answer: letters[0],
        answerText: letters[0]
      }), question.bankId || '', index)
    }

    if (question.type === QUESTION_TYPES.MULTIPLE) {
      const letters = extractOptionLetters(rawAnswer)
      if (!letters.length) {
        return question
      }

      return normalizeQuestion(Object.assign({}, question, {
        answer: letters,
        answerText: letters.join('、')
      }), question.bankId || '', index)
    }

    if (question.type === QUESTION_TYPES.JUDGE) {
      const answer = normalizeJudgeAnswer(rawAnswer)
      if (!answer) {
        return question
      }

      return normalizeQuestion(Object.assign({}, question, {
        answer: answer,
        answerText: answer
      }), question.bankId || '', index)
    }

    return normalizeQuestion(Object.assign({}, question, {
      answer: rawAnswer,
      answerText: rawAnswer
    }), question.bankId || '', index)
  })
}

function parseMarkdownAnswerSheetQuestionText(text, options) {
  const config = options || {}
  const lines = tokenizeLines(text)
  const questions = []
  const answerMap = {}
  let currentSection = null
  let currentQuestion = null
  let bankName = config.bankName || '导入题库'
  let inAnswerSection = false
  let currentPartStartIndex = 0
  let answerSectionBaseIndex = 0

  function pushCurrentQuestion() {
    if (!currentQuestion) {
      return
    }

    const question = buildQuestionFromTemplateBlock(currentQuestion, questions.length)
    if (isImportCandidateQuestion(question)) {
      questions.push(question)
    }
    currentQuestion = null
  }

  function processQuestionLine(line, lineIndex) {
    const section = resolveTemplateSection(line)
    if (section) {
      pushCurrentQuestion()
      currentSection = section
      if (!questions.length && (!config.bankName || config.bankName === '导入题库') && lineIndex === 0) {
        bankName = line
      }
      return
    }

    if (!currentSection) {
      if (!questions.length && !isQuestionLine(line) && !isTemplateNoteLine(line)) {
        bankName = line
      }
      return
    }

    if (isQuestionLine(line)) {
      pushCurrentQuestion()
      currentQuestion = createQuestionBlock(currentSection, line)
      return
    }

    if (!currentQuestion) {
      return
    }

    const optionInfo = parseOptionWithAnswer(line)
    if (optionInfo) {
      currentQuestion.options.push(optionInfo.option)
      if (optionInfo.answer) {
        currentQuestion.answerLines = [optionInfo.answer]
      }
      return
    }

    const answer = parseMetaLine(line, ANSWER_KEYS)
    if (answer !== null) {
      currentQuestion.answerLines = answer ? [answer] : []
      return
    }

    const analysis = parseMetaLine(line, ANALYSIS_KEYS)
    if (analysis !== null) {
      currentQuestion.analysisLines = analysis ? [analysis] : []
      return
    }

    if (currentSection.kind === 'choice' && appendToLastOption(currentQuestion, line)) {
      return
    }

    currentQuestion.titleLines.push(line)
  }

  lines.forEach(function (line, lineIndex) {
    if (!line) {
      return
    }

    if (/^-{3,}$/.test(line)) {
      pushCurrentQuestion()
      currentSection = null
      currentQuestion = null
      return
    }

    if (isAnswerSectionTitle(line)) {
      pushCurrentQuestion()
      inAnswerSection = true
      answerSectionBaseIndex = currentPartStartIndex
      currentSection = null
      currentQuestion = null
      return
    }

    if (inAnswerSection) {
      const answerItem = parseAnswerIndexLine(line)
      if (answerItem) {
        answerMap[answerSectionBaseIndex + answerItem.index] = answerItem.answer
        return
      }

      if (resolveTemplateSection(line)) {
        return
      }

      inAnswerSection = false
      currentPartStartIndex = questions.length
    }

    processQuestionLine(line, lineIndex)
  })

  pushCurrentQuestion()

  const finalQuestions = applyAnswerMapToQuestions(questions, answerMap).filter(isValidQuestion)

  return {
    bank: normalizeBank({
      name: bankName,
      description: ''
    }),
    questions: finalQuestions
  }
}

function hasMarkdownAnswerSheet(text) {
  const lines = tokenizeLines(text)
  let inAnswerSection = false
  let answerItemCount = 0

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (!line) {
      continue
    }

    if (isAnswerSectionTitle(line)) {
      inAnswerSection = true
      answerItemCount = 0
      continue
    }

    if (!inAnswerSection) {
      continue
    }

    if (parseAnswerIndexLine(line)) {
      answerItemCount += 1
      if (answerItemCount >= 2) {
        return true
      }
      continue
    }

    if (resolveTemplateSection(line)) {
      continue
    }

    if (isQuestionLine(line)) {
      inAnswerSection = false
      answerItemCount = 0
    }
  }

  return false
}

function parseTemplateQuestionText(text, options) {
  const config = options || {}
  const lines = tokenizeLines(text)
  const questions = []
  let currentSection = null
  let currentQuestion = null
  let readingMaterialLines = []
  let bankName = config.bankName || '导入题库'
  let inAnswerSection = false
  let currentPartStartIndex = 0
  let answerSectionBaseIndex = 0
  const answerMap = {}

  function pushCurrentQuestion() {
    if (!currentQuestion) {
      return
    }

    const question = buildQuestionFromTemplateBlock(currentQuestion, questions.length)
    if (isImportCandidateQuestion(question)) {
      questions.push(question)
    }
    currentQuestion = null
  }

  lines.forEach(function (line, lineIndex) {
    if (!line) {
      return
    }

    if (/^-{3,}$/.test(line)) {
      pushCurrentQuestion()
      currentSection = null
      currentQuestion = null
      readingMaterialLines = []
      return
    }

    if (isAnswerSectionTitle(line)) {
      pushCurrentQuestion()
      inAnswerSection = true
      answerSectionBaseIndex = currentPartStartIndex
      currentSection = null
      currentQuestion = null
      readingMaterialLines = []
      return
    }

    if (inAnswerSection) {
      const answerItem = parseAnswerIndexLine(line)
      if (answerItem) {
        answerMap[answerSectionBaseIndex + answerItem.index] = answerItem.answer
        return
      }

      inAnswerSection = false
      currentPartStartIndex = questions.length
    }

    const section = resolveTemplateSection(line)
    if (section) {
      pushCurrentQuestion()
      currentSection = section
      readingMaterialLines = []
      if (!questions.length && (!config.bankName || config.bankName === '导入题库') && lineIndex === 0) {
        bankName = line
      }
      return
    }

    if (!currentSection) {
      if (!questions.length && !isQuestionLine(line) && !isTemplateNoteLine(line)) {
        bankName = line
      }
      return
    }

    if (isTemplateNoteLine(line)) {
      pushCurrentQuestion()
      return
    }

    if (currentSection.kind === 'reading' && isReadingMarkerLine(line)) {
      pushCurrentQuestion()
      readingMaterialLines = []
      return
    }

    if (isQuestionLine(line)) {
      pushCurrentQuestion()
      currentQuestion = createQuestionBlock(currentSection, line)
      if (currentSection.kind === 'reading') {
        currentQuestion.materialTitle = readingMaterialLines[0] || ''
        currentQuestion.materialContent = readingMaterialLines.join('\n')
      }
      return
    }

    if (!currentQuestion) {
      if (currentSection.kind === 'reading') {
        readingMaterialLines.push(line)
        return
      }

      if (shouldStartQuestionWithoutNumber(currentSection, line)) {
        currentQuestion = createQuestionBlock(currentSection, line)
        return
      }

      if (currentSection.kind === 'term' || currentSection.kind === 'essay') {
        currentQuestion = createQuestionBlock(currentSection, line)
      }
      return
    }

    if (shouldAutoCloseQuestion(currentSection, currentQuestion, line)) {
      pushCurrentQuestion()
      currentQuestion = createQuestionBlock(currentSection, line)
      return
    }

    const optionInfo = parseOptionWithAnswer(line)
    if (optionInfo) {
      currentQuestion.options.push(optionInfo.option)
      currentQuestion.capture = ''
      if (optionInfo.answer) {
        currentQuestion.answerLines = [optionInfo.answer]
        currentQuestion.capture = 'answer'
      }
      return
    }

    const answer = parseMetaLine(line, ANSWER_KEYS)
    if (answer !== null) {
      currentQuestion.answerLines = answer ? [answer] : []
      currentQuestion.capture = 'answer'
      return
    }

    const analysis = parseMetaLine(line, ANALYSIS_KEYS)
    if (analysis !== null) {
      currentQuestion.analysisLines = analysis ? [analysis] : []
      currentQuestion.capture = 'analysis'
      return
    }

    if (currentQuestion.capture === 'answer') {
      currentQuestion.answerLines.push(line)
      return
    }

    if (currentQuestion.capture === 'analysis') {
      currentQuestion.analysisLines.push(line)
      return
    }

    if (currentSection.kind === 'choice' && appendImplicitChoiceOption(currentQuestion, line)) {
      return
    }

    if (currentSection.kind === 'choice' && appendToLastOption(currentQuestion, line)) {
      return
    }

    currentQuestion.titleLines.push(line)
  })

  pushCurrentQuestion()

  return {
    bank: normalizeBank({
      name: bankName,
      description: ''
    }),
    questions: applyAnswerMapToQuestions(questions, answerMap).filter(isValidQuestion)
  }
}

function parseQuestionText(text, options) {
  const config = options || {}

  if (hasMarkdownAnswerSheet(text)) {
    const markdownAnswerSheetResult = parseMarkdownAnswerSheetQuestionText(text, config)

    if (markdownAnswerSheetResult.questions.length) {
      markdownAnswerSheetResult.bank.questionCount = markdownAnswerSheetResult.questions.length
      return markdownAnswerSheetResult
    }
  }

  const templateResult = parseTemplateQuestionText(text, config)

  if (templateResult.questions.length) {
    templateResult.bank.questionCount = templateResult.questions.length
    return templateResult
  }
  const fallbackBankName = config.bankName || '导入题库'
  const lines = tokenizeLines(text)
  const questions = []
  let bankName = fallbackBankName
  let description = ''
  let currentSection = null
  let currentQuestion = null

  function pushCurrentQuestion() {
    if (!currentQuestion) {
      return
    }

    const question = buildQuestionFromBlock(currentQuestion, questions.length)
    if (isValidQuestion(question)) {
      questions.push(question)
    }
    currentQuestion = null
  }

  lines.forEach(function (line) {
    const section = resolveSection(line)
    if (section) {
      pushCurrentQuestion()
      currentSection = section
      return
    }

    const bankTitle = parseMetaLine(line, BANK_NAME_KEYS)
    if (bankTitle) {
      bankName = bankTitle
      return
    }

    const desc = parseMetaLine(line, BANK_DESC_KEYS)
    if (desc) {
      description = desc
      return
    }

    if (/^#{1,3}\s+/.test(line) && !questions.length && !currentQuestion) {
      bankName = trim(line.replace(/^#{1,3}\s+/, ''))
      return
    }

    if (!currentSection) {
      return
    }

    if (
      currentQuestion &&
      currentQuestion.capture &&
      (currentSection.kind === 'essay' || currentSection.kind === 'term' || currentSection.kind === 'reading') &&
      isQuestionLine(line)
    ) {
      if (currentQuestion.capture === 'answer') {
        currentQuestion.answerLines.push(line)
      } else if (currentQuestion.capture === 'analysis') {
        currentQuestion.analysisLines.push(line)
      }
      return
    }

    if (currentQuestion && shouldAutoCloseQuestion(currentSection, currentQuestion, line)) {
      pushCurrentQuestion()
    }

    if (isQuestionLine(line)) {
      pushCurrentQuestion()
      currentQuestion = createQuestionBlock(currentSection, line)
      return
    }

    if (!currentQuestion && shouldStartQuestionWithoutNumber(currentSection, line)) {
      currentQuestion = createQuestionBlock(currentSection, line)
      return
    }

    if (!currentQuestion) {
      return
    }

    const optionInfo = parseOptionWithAnswer(line)
    if (optionInfo) {
      currentQuestion.options.push(optionInfo.option)
      currentQuestion.capture = ''
      if (optionInfo.answer) {
        currentQuestion.answerLines = [optionInfo.answer]
        currentQuestion.capture = 'answer'
      }
      return
    }

    const answer = parseMetaLine(line, ANSWER_KEYS)
    if (answer !== null) {
      currentQuestion.answerLines = answer ? [answer] : []
      currentQuestion.capture = 'answer'
      return
    }

    const analysis = parseMetaLine(line, ANALYSIS_KEYS)
    if (analysis !== null) {
      currentQuestion.analysisLines = analysis ? [analysis] : []
      currentQuestion.capture = 'analysis'
      return
    }

    if (currentQuestion.capture === 'answer') {
      currentQuestion.answerLines.push(line)
      return
    }

    if (currentQuestion.capture === 'analysis') {
      currentQuestion.analysisLines.push(line)
      return
    }

    if (currentSection.kind === 'choice' && appendImplicitChoiceOption(currentQuestion, line)) {
      return
    }

    currentQuestion.titleLines.push(line)
  })

  pushCurrentQuestion()

  const bank = normalizeBank({
    name: bankName,
    description: description
  })

  const normalizedQuestions = questions.map(function (question, index) {
    return normalizeQuestion(question, bank.id, index)
  }).filter(isValidQuestion)

  const finalQuestions = normalizedQuestions.length
    ? normalizedQuestions
    : fallbackParseLooseQuestions(text)

  bank.questionCount = finalQuestions.length

  return {
    bank: bank,
    questions: finalQuestions
  }
}

function judgeAnswer(question, userAnswer) {
  const answer = question.answer

  if (question.type === QUESTION_TYPES.SINGLE) {
    const correct = normalizeOptionAnswer(userAnswer) === normalizeOptionAnswer(answer)
    return {
      canJudge: true,
      isCorrect: correct,
      correctAnswer: normalizeOptionAnswer(answer),
      correctAnswerList: [normalizeOptionAnswer(answer)],
      analysis: question.analysis || (correct ? '回答正确。' : '回答错误。')
    }
  }

  if (question.type === QUESTION_TYPES.MULTIPLE) {
    const correctAnswers = Array.isArray(answer) ? answer.slice().sort() : extractOptionLetters(answer).sort()
    const userAnswers = Array.isArray(userAnswer) ? userAnswer.slice().sort() : extractOptionLetters(userAnswer).sort()
    const correct = correctAnswers.length === userAnswers.length && correctAnswers.every(function (item, index) {
      return item === userAnswers[index]
    })

    return {
      canJudge: true,
      isCorrect: correct,
      correctAnswer: correctAnswers.join('、'),
      correctAnswerList: correctAnswers,
      analysis: question.analysis || (correct ? '回答正确。' : '回答错误，请检查漏选或错选。')
    }
  }

  if (question.type === QUESTION_TYPES.JUDGE) {
    const normalizedAnswer = normalizeJudgeAnswer(answer)
    const normalizedUserAnswer = normalizeJudgeAnswer(userAnswer)
    const correct = normalizedAnswer && normalizedAnswer === normalizedUserAnswer

    return {
      canJudge: true,
      isCorrect: correct,
      correctAnswer: normalizedAnswer,
      correctAnswerList: [normalizedAnswer],
      analysis: question.analysis || (correct ? '回答正确。' : '回答错误。')
    }
  }

  if (question.type === QUESTION_TYPES.FILL) {
    const answers = Array.isArray(answer) ? answer : [answer]
    const blankCount = Number(question.blankCount || 0)

    if (blankCount > 1) {
      const userAnswers = splitBlankAnswers(userAnswer)
      const correct = userAnswers.length === answers.length && answers.every(function (item, index) {
        return normalizeBlankAnswer(item) === normalizeBlankAnswer(userAnswers[index])
      })

      return {
        canJudge: true,
        isCorrect: correct,
        correctAnswer: answers.join(' | '),
        correctAnswerList: answers,
        analysis: question.analysis || (correct ? '回答正确。' : '多空题请按顺序填写答案。')
      }
    }

    const normalizedUserAnswer = normalizeBlankAnswer(userAnswer)
    const correct = answers.some(function (item) {
      return normalizeBlankAnswer(item) === normalizedUserAnswer
    })

    return {
      canJudge: true,
      isCorrect: correct,
      correctAnswer: answers.join(' / '),
      correctAnswerList: answers,
      analysis: question.analysis || (correct ? '回答正确。' : '答案不匹配，请对照参考答案。')
    }
  }

  return {
    canJudge: false,
    isCorrect: false,
    correctAnswer: formatAnswerForDisplay(question),
    correctAnswerList: [],
    analysis: question.analysis || '主观题暂不自动判分，先展示参考答案。'
  }
}

function getOptionKey(option, index) {
  const match = trim(option).match(/^([A-H])[.．、)）]/)
  return match ? match[1] : String.fromCharCode(65 + index)
}

function decorateQuestion(question) {
  let optionList = (question.options || []).map(function (option, index) {
    return {
      key: getOptionKey(option, index),
      text: repairMojibakeText(trim(option)).replace(/^[A-H][.．、)）]\s*/, '')
    }
  })

  if (question.type === QUESTION_TYPES.JUDGE) {
    optionList = [
      { key: '正确', text: '正确' },
      { key: '错误', text: '错误' }
    ]
  }

  return Object.assign({}, question, {
    title: repairMojibakeText(question.title || question.question || ''),
    question: repairMojibakeText(question.question || question.title || ''),
    answer: Array.isArray(question.answer)
      ? question.answer.map(repairMojibakeText)
      : repairMojibakeText(question.answer),
    answerText: repairMojibakeText(formatAnswerForDisplay(question)),
    analysis: repairMojibakeText(question.analysis || ''),
    materialLabel: repairMojibakeText(question.materialLabel || ''),
    materialTitle: repairMojibakeText(question.materialTitle || ''),
    materialContent: repairMojibakeText(question.materialContent || ''),
    keywords: Array.isArray(question.keywords) ? question.keywords.map(repairMojibakeText) : question.keywords,
    typeText: getTypeText(question.type, question.typeLabel),
    optionList: optionList
  })
}

module.exports = {
  QUESTION_TYPES: QUESTION_TYPES,
  TYPE_TEXT: TYPE_TEXT,
  getTypeText: getTypeText,
  normalizeQuestion: normalizeQuestion,
  normalizeBank: normalizeBank,
  normalizeAnswer: normalizeAnswer,
  inferQuestionType: inferQuestionType,
  parseQuestionText: parseQuestionText,
  judgeAnswer: judgeAnswer,
  decorateQuestion: decorateQuestion,
  isValidQuestion: isValidQuestion,
  formatAnswerForDisplay: formatAnswerForDisplay,
  formatAnswerWithOptions: formatAnswerWithOptions,
  formatUserAnswerForStorage: formatUserAnswerForStorage
}
