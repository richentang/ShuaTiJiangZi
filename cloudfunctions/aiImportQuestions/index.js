const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const QUESTION_TYPES = {
  SINGLE: 'single',
  MULTIPLE: 'multiple',
  JUDGE: 'judge',
  FILL: 'fill',
  ESSAY: 'essay'
}

const TYPE_LABELS = {
  single: '选择题',
  multiple: '选择题',
  judge: '判断题',
  fill: '填空题',
  essay: '简答题'
}

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function requestJson(url, headers, body) {
  return new Promise(function (resolve, reject) {
    const request = https.request(url, {
      method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }, headers || {})
    }, function (response) {
      let raw = ''
      response.setEncoding('utf8')
      response.on('data', function (chunk) {
        raw += chunk
      })
      response.on('end', function () {
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error('AI_HTTP_' + response.statusCode + ':' + raw))
          return
        }

        try {
          resolve(JSON.parse(raw))
        } catch (error) {
          reject(error)
        }
      })
    })

    request.on('error', reject)
    request.write(body)
    request.end()
  })
}

function extractMessageContent(result) {
  if (!result) {
    return ''
  }

  const choice = Array.isArray(result.choices) ? result.choices[0] : null
  const message = choice && choice.message ? choice.message : null
  const content = message ? message.content : ''

  if (typeof content === 'string') {
    return content
  }

  if (Array.isArray(content)) {
    return content.map(function (item) {
      return item && item.type === 'text' ? item.text : ''
    }).join('\n')
  }

  return ''
}

function parseJsonBlock(text) {
  const raw = trim(text).replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/, '').trim()

  try {
    return JSON.parse(raw)
  } catch (error) {
    const firstBrace = raw.indexOf('{')
    const lastBrace = raw.lastIndexOf('}')
    if (firstBrace > -1 && lastBrace > firstBrace) {
      return JSON.parse(raw.slice(firstBrace, lastBrace + 1))
    }
    throw error
  }
}

function normalizeQuestionType(type, question) {
  const text = trim(type).toLowerCase()
  const options = Array.isArray(question && question.options) ? question.options.filter(Boolean) : []
  const answer = question && question.answer

  if (/multiple|多选/.test(text)) {
    return QUESTION_TYPES.MULTIPLE
  }

  if (/judge|true|false|判断/.test(text)) {
    return QUESTION_TYPES.JUDGE
  }

  if (/fill|blank|填空/.test(text)) {
    return QUESTION_TYPES.FILL
  }

  if (/essay|subjective|简答|问答|论述/.test(text)) {
    return QUESTION_TYPES.ESSAY
  }

  if (/single|choice|选择|单选/.test(text)) {
    return QUESTION_TYPES.SINGLE
  }

  if (options.length) {
    if (Array.isArray(answer)) {
      return answer.length > 1 ? QUESTION_TYPES.MULTIPLE : QUESTION_TYPES.SINGLE
    }

    const letters = trim(answer).toUpperCase().match(/[A-H]/g) || []
    return letters.length > 1 ? QUESTION_TYPES.MULTIPLE : QUESTION_TYPES.SINGLE
  }

  if (Array.isArray(answer)) {
    return QUESTION_TYPES.FILL
  }

  if (/^(正确|错误|对|错|true|false)$/i.test(trim(answer))) {
    return QUESTION_TYPES.JUDGE
  }

  return QUESTION_TYPES.ESSAY
}

function normalizeOptions(options) {
  return (Array.isArray(options) ? options : []).map(function (item, index) {
    const text = trim(item)
    if (!text) {
      return ''
    }

    if (/^[A-H][.．、)）]\s*/.test(text)) {
      return text.replace(/^([A-H])[.．、)）]\s*/, '$1. ')
    }

    return String.fromCharCode(65 + index) + '. ' + text
  }).filter(Boolean)
}

function normalizeImportedOptions(options) {
  return normalizeOptions(options).map(function (item, index) {
    const text = trim(item)
      .replace(/^[\s\u25cb\u25cf\u25ef\u25c9\u25ce\u2022\u221a\u2713\u2714]+/, '')
      .trim()

    if (!text) {
      return ''
    }

    if (/^[A-H][.\u3001\uff0e)\uff09\u3002\uff1a:、．\s]/i.test(text)) {
      return text.replace(/^([A-H])[.\u3001\uff0e)\uff09\u3002\uff1a:、．\s]*/i, function (_, letter) {
        return letter.toUpperCase() + '. '
      })
    }

    return String.fromCharCode(65 + index) + '. ' + text
  }).filter(Boolean)
}

function normalizeJudgeAnswer(answer) {
  const text = trim(answer).toLowerCase()

  if (['正确', '对', 'true', 't', 'yes', 'y', '1'].indexOf(text) > -1) {
    return '正确'
  }

  if (['错误', '错', 'false', 'f', 'no', 'n', '0'].indexOf(text) > -1) {
    return '错误'
  }

  return ''
}

function extractOptionLetters(value) {
  const letters = trim(value).toUpperCase().match(/[A-H]/g) || []
  const unique = []

  letters.forEach(function (letter) {
    if (unique.indexOf(letter) === -1) {
      unique.push(letter)
    }
  })

  return unique
}

function splitFillAnswers(answer) {
  if (Array.isArray(answer)) {
    return answer.map(trim).filter(Boolean)
  }

  return trim(answer).split(/[\n,，;/；|]+/).map(trim).filter(Boolean)
}

function buildAnswerPayload(type, answer) {
  if (type === QUESTION_TYPES.SINGLE) {
    const letters = Array.isArray(answer) ? answer : extractOptionLetters(answer)
    return {
      answer: letters[0] || '',
      answerText: letters[0] || ''
    }
  }

  if (type === QUESTION_TYPES.MULTIPLE) {
    const letters = Array.isArray(answer)
      ? answer.map(function (item) { return trim(item).toUpperCase() }).filter(Boolean)
      : extractOptionLetters(answer)
    return {
      answer: letters,
      answerText: letters.join('、')
    }
  }

  if (type === QUESTION_TYPES.JUDGE) {
    const normalized = normalizeJudgeAnswer(answer)
    return {
      answer: normalized,
      answerText: normalized
    }
  }

  if (type === QUESTION_TYPES.FILL) {
    const values = splitFillAnswers(answer)
    return {
      answer: values,
      answerText: values.join(' / ')
    }
  }

  const text = trim(answer)
  return {
    answer: text,
    answerText: text
  }
}

function normalizeSpaces(text) {
  return trim(text)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/^[\u25cb\u25cf\u25ef\u25c9\u25ce\u2022]\s*/, '')
    .replace(/^[#>*\-\s]+/, '')
    .trim()
}

function hasInlineChoiceOptions(line) {
  const matches = normalizeSpaces(line).match(/[A-H][.\u3001\uff0e)\uff09\u3002\uff1a:]\s*\S/g) || []
  return matches.length >= 2
}

function splitInlineChoiceOptions(text) {
  return trim(text)
    .replace(/\r/g, '\n')
    .split('\n')
    .map(function (line) {
      const normalized = normalizeSpaces(line)

      if (!hasInlineChoiceOptions(normalized)) {
        return normalized
      }

      return normalized
        .replace(/\s*([A-H])[\.\u3001\uff0e)\uff09\u3002\uff1a:]\s*/g, '\n$1. ')
        .replace(/^\n/, '')
        .replace(/\n{2,}/g, '\n')
        .trim()
    })
    .join('\n')
}

function isNumberedQuestionLine(line) {
  const text = normalizeSpaces(line)
  return /^(?:第\s*)?\d{1,4}\s*[\.\u3001\uff0e\)\uff09:\uff1a]\s*\S+/.test(text) ||
    /^[\(\uff08]\s*\d{1,4}\s*[\)\uff09]\s*\S+/.test(text)
}

function getQuestionNumber(line) {
  const text = normalizeSpaces(line)
  const match = text.match(/^(?:第\s*)?(\d{1,4})\s*[\.\u3001\uff0e\)\uff09:\uff1a]/) ||
    text.match(/^[\(\uff08]\s*(\d{1,4})\s*[\)\uff09]/)
  return match ? Number(match[1]) : 0
}

function stripNumberPrefix(line) {
  return normalizeSpaces(line)
    .replace(/^(?:第\s*)?\d{1,4}\s*[\.\u3001\uff0e\)\uff09:\uff1a]\s*/, '')
    .replace(/^[\(\uff08]\s*\d{1,4}\s*[\)\uff09]\s*/, '')
    .trim()
}

function getSectionTypeHint(line) {
  const text = normalizeSpaces(line)

  if (/多选|多项|不定项/.test(text)) {
    return QUESTION_TYPES.MULTIPLE
  }

  if (/单选|单项/.test(text)) {
    return QUESTION_TYPES.SINGLE
  }

  if (/判断|正误/.test(text)) {
    return QUESTION_TYPES.JUDGE
  }

  if (/填空|补空/.test(text)) {
    return QUESTION_TYPES.FILL
  }

  if (/简答|问答|论述|材料|案例|主观/.test(text)) {
    return QUESTION_TYPES.ESSAY
  }

  return ''
}

function isLikelySectionHeading(line) {
  const text = normalizeSpaces(line)
  return !!getSectionTypeHint(text) && !isNumberedQuestionLine(text) && text.length <= 40
}

function isAnswerOrAnalysisLine(line) {
  return /^(答案|参考答案|正确答案|解析|答案解析)\s*[:：]/.test(normalizeSpaces(line))
}

function shouldAttachToCurrentBlock(line, currentBlock) {
  if (!currentBlock) {
    return false
  }

  if (isOptionLine(line) || isAnswerOrAnalysisLine(line)) {
    return true
  }

  return !isLikelySectionHeading(line) && !isNumberedQuestionLine(line)
}

function buildCandidateQuestionBlocks(cleanedText) {
  const lines = trim(cleanedText)
    .split('\n')
    .map(normalizeSpaces)
    .filter(Boolean)
  const blocks = []
  let sectionTitle = ''
  let sectionType = ''
  let currentBlock = null

  function flushCurrentBlock() {
    if (!currentBlock || !currentBlock.lines.length) {
      currentBlock = null
      return
    }

    const raw = currentBlock.lines.join('\n').trim()
    if (raw) {
      blocks.push(Object.assign({}, currentBlock, {
        raw: raw,
        text: raw
      }))
    }
    currentBlock = null
  }

  lines.forEach(function (line) {
    if (isLikelySectionHeading(line)) {
      flushCurrentBlock()
      sectionTitle = line
      sectionType = getSectionTypeHint(line)
      return
    }

    if (isNumberedQuestionLine(line)) {
      flushCurrentBlock()
      currentBlock = {
        index: blocks.length,
        number: getQuestionNumber(line) || blocks.length + 1,
        section: sectionTitle,
        typeHint: sectionType,
        lines: [line]
      }
      return
    }

    if (shouldAttachToCurrentBlock(line, currentBlock)) {
      currentBlock.lines.push(line)
    }
  })

  flushCurrentBlock()

  return blocks.filter(function (block) {
    const raw = trim(block.raw)
    return raw.length >= 8 && !strictIsFragmentTitle(raw, {
      options: []
    })
  }).slice(0, 120)
}

function parseOptionsFromBlock(block) {
  const options = []
  const lines = String(block && block.raw || '')
    .split('\n')
    .map(normalizeSpaces)
    .filter(Boolean)

  lines.forEach(function (line) {
    if (!isOptionLine(line)) {
      return
    }

    const normalized = line.replace(/^([A-H])[.\u3001\uff0e)\uff09\u3002\uff1a:\s]+/i, function (_, letter) {
      return letter.toUpperCase() + '. '
    })
    const letter = normalized.charAt(0).toUpperCase()
    const existing = options.some(function (item) {
      return item.charAt(0).toUpperCase() === letter
    })
    if (!existing) {
      options.push(normalized)
    }
  })

  return options
}

function buildQuestionFromCandidateBlock(block, index) {
  const options = parseOptionsFromBlock(block)
  const lines = String(block && block.raw || '')
    .split('\n')
    .map(normalizeSpaces)
    .filter(Boolean)
  const titleLines = []

  lines.forEach(function (line) {
    if (!isOptionLine(line) && !isAnswerOrAnalysisLine(line)) {
      titleLines.push(line)
    }
  })

  const title = stripNumberPrefix(titleLines.join(' '))
  const type = options.length >= 2
    ? (block.typeHint === QUESTION_TYPES.MULTIPLE ? QUESTION_TYPES.MULTIPLE : QUESTION_TYPES.SINGLE)
    : (block.typeHint || QUESTION_TYPES.ESSAY)

  return normalizeQuestion({
    type: type,
    title: title,
    options: options,
    answer: '',
    analysis: ''
  }, index)
}

function buildFallbackQuestionsFromBlocks(blocks) {
  return (blocks || []).map(buildQuestionFromCandidateBlock).filter(isValidQuestion)
}

function formatCandidateBlocksForPrompt(blocks) {
  return (blocks || []).map(function (block, index) {
    return [
      '[[BLOCK ' + (index + 1) + ']]',
      'number: ' + (block.number || index + 1),
      'section: ' + trim(block.section || ''),
      'typeHint: ' + trim(block.typeHint || ''),
      'raw:',
      trim(block.raw || '')
    ].join('\n')
  }).join('\n\n')
}

function strictNormalizeTitle(title) {
  return normalizeSpaces(title)
    .replace(/\r/g, '\n')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function strictStripQuestionPrefix(title) {
  return strictNormalizeTitle(title)
    .replace(/^\[[^\]]{1,12}\]\s*(?:[\u0028\uff08]\s*\d+\s*\u5206\s*[\u0029\uff09])?\s*/i, '')
    .replace(/^(?:\u7b2c\s*)?\d{1,4}\s*[\.\u3001\uff0e\)\uff09]\s*/, '')
    .replace(/^[\u0028\uff08]\s*\d{1,4}\s*[\u0029\uff09]\s*/, '')
    .trim()
}

function strictHasQuestionSignal(title) {
  const value = strictStripQuestionPrefix(title)

  return /[?\uff1f]|_{2,}|____|[\u0028\uff08]\s*[\u0029\uff09]|\u4e0b\u5217|\u4ee5\u4e0b|\u54ea|\u4ec0\u4e48|\u4e3a\u4f55|\u4e3a\u4ec0\u4e48|\u5982\u4f55|\u600e\u6837|\u7b80\u8ff0|\u8bf4\u660e|\u8bba\u8ff0|\u5224\u65ad|\u662f\u5426|\u5c5e\u4e8e|\u4e0d\u5c5e\u4e8e|\u4f53\u73b0|\u6a21\u5f0f|\u539f\u5219|\u7279\u5f81|\u5185\u5bb9|\u542b\u4e49|\u6982\u5ff5|\u8868\u73b0|\u539f\u56e0|\u4f5c\u7528|\u610f\u4e49|\u5173\u7cfb|\u9002\u914d\u5668|\u5bf9\u8c61|\u5206\u7c7b|\u91c7\u7528|\u5e94\u5f53|\u53ef\u4ee5|\u80fd\u591f|\u6b63\u786e|\u9519\u8bef/.test(value)
}

function strictIsAnswerFragmentTitle(title, question) {
  const value = strictNormalizeTitle(title)
  const body = strictStripQuestionPrefix(value)
  const options = Array.isArray(question && question.options) ? question.options : []

  if (options.length > 0) {
    return false
  }

  if (/^\d{1,4}\s+(?:[\u4e00-\u9fa5A-Za-z]+[\s,，、]*){1,8}$/.test(value) && !strictHasQuestionSignal(value)) {
    return true
  }

  if (/^\d{1,4}\s+[\u4e00-\u9fa5A-Za-z]{1,8}(?:[\s,，、]+[\u4e00-\u9fa5A-Za-z]{1,8}){0,6}$/.test(value) && body.length <= 24 && !/[?\uff1f]|\u3002|\.|\uff1b|;/.test(value)) {
    return true
  }

  if (/^(?:\d{1,4}\s+)?(?:\u6cdb\u5316|\u7ec4\u5408|\u7ee7\u627f|\u5173\u8054|\u4f9d\u8d56|\u805a\u5408|\u5b9e\u73b0|\u63a5\u53e3|generalization|composition|inheritance|association|dependency|aggregation)(?:[\s,，、]+(?:\u6cdb\u5316|\u7ec4\u5408|\u7ee7\u627f|\u5173\u8054|\u4f9d\u8d56|\u805a\u5408|\u5b9e\u73b0|\u63a5\u53e3|generalization|composition|inheritance|association|dependency|aggregation))*$/i.test(body)) {
    return true
  }

  return false
}

function strictIsFragmentTitle(title, question) {
  const body = strictStripQuestionPrefix(title)
  const options = Array.isArray(question && question.options) ? question.options : []

  if (!body) {
    return true
  }

  if (/^\d{1,4}$/.test(body) || /^[A-H]$/i.test(body)) {
    return true
  }

  if (/^[\d\sA-Ha-h.,\u3001\uff0c;；:\uff1a\)\]\u0028\uff08\uff09]+$/.test(body)) {
    return true
  }

  if (strictIsAnswerFragmentTitle(title, question)) {
    return true
  }

  if (body.length <= 4 && !strictHasQuestionSignal(body) && options.length < 2) {
    return true
  }

  if (/^(?:answer|analysis|question|score|\u7b54\u6848|\u89e3\u6790|\u53c2\u8003\u7b54\u6848|\u6b63\u786e\u7b54\u6848|\u9898\u76ee|\u5206\u503c|\u5f97\u5206|\u4f5c\u4e1a|\u7ec3\u4e60|\u8003\u8bd5|\u8bd5\u5377)$/i.test(body)) {
    return true
  }

  return false
}

function stripQuestionPrefix(text) {
  return normalizeSpaces(text)
    .replace(/^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?\s*/i, '')
    .replace(/^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]\s*/, '')
    .replace(/^[（(]\s*\d{1,4}\s*[）)]\s*/, '')
    .trim()
}

function hasQuestionSignal(text) {
  const value = stripQuestionPrefix(text)

  return /[?？]|_{2,}|____|[（(]\s*[）)]|下列|以下|哪|什么|为何|为什么|如何|怎样|简述|说明|论述|判断|是否|属于|不属于|体现|模式|原则|特征|内容|含义|概念|表现|原因|作用|意义|关系|应当|可以|能够|正确|错误/.test(value)
}

function isFragmentTitle(title, question) {
  const value = normalizeSpaces(title)
  const body = stripQuestionPrefix(value)
  const options = Array.isArray(question && question.options) ? question.options : []

  if (!body) {
    return true
  }

  if (/^\d{1,4}$/.test(body) || /^[A-H]$/i.test(body)) {
    return true
  }

  if (/^[\d\sA-Ha-h.,，、;；:：()[\]（）]+$/.test(body)) {
    return true
  }

  if (body.length <= 4 && !hasQuestionSignal(body) && options.length < 2) {
    return true
  }

  if (/^(答案|解析|参考答案|正确答案|题目|分值|得分|作业|练习|考试|试卷)$/i.test(body)) {
    return true
  }

  return false
}

function isQuestionStartLine(line) {
  const text = normalizeSpaces(line)

  return /^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]\s*\S+/.test(text) ||
    /^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?\s*\S+/.test(text) ||
    /^\d{1,4}\s*[\.、．\)、)]?\s*\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?/.test(text) ||
    hasQuestionSignal(text)
}

function isOptionLine(line) {
  return /^[\u25cb\u25cf\u25ef\u25c9\u25ce\u2022\s]*[A-H][.\u3001\uff0e)\uff09\u3002\uff1a:、．\s]\s*\S+/i.test(normalizeSpaces(line))
}

function isStandaloneQuestionNumber(line) {
  return /^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]?$/.test(normalizeSpaces(line))
}

function cleanOcrImportText(rawText) {
  const lines = splitInlineChoiceOptions(rawText)
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map(normalizeSpaces)
    .filter(Boolean)
  const output = []

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const next = lines[index + 1] || ''

    if (/^第?\s*\d+\s*页\s*(?:\/\s*\d+\s*)?$/.test(line)) {
      continue
    }

    if (isStandaloneQuestionNumber(line)) {
      if (next && (isQuestionStartLine(next) || stripQuestionPrefix(next).length >= 8)) {
        output.push(line.replace(/[\.、．\)、)]?$/, '. ') + next)
        index += 1
      }
      continue
    }

    if (/^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?$/.test(line) && next) {
      output.push(line + ' ' + next)
      index += 1
      continue
    }

    if (isOptionLine(line)) {
      output.push(line)
      continue
    }

    output.push(line)
  }

  return output.join('\n')
}

function normalizeQuestion(question, index) {
  const type = normalizeQuestionType(question.type, question)
  const answerPayload = buildAnswerPayload(type, question.answer)
  const options = type === QUESTION_TYPES.SINGLE || type === QUESTION_TYPES.MULTIPLE
    ? normalizeImportedOptions(question.options)
    : []
  const title = trim(question.title || question.stem || question.question)

  return {
    id: 'draft_question_' + Date.now() + '_' + index,
    type: type,
    typeLabel: TYPE_LABELS[type],
    title: title,
    options: options,
    answer: answerPayload.answer,
    answerText: answerPayload.answerText,
    analysis: trim(question.analysis),
    analysisSource: trim(question.analysis) ? 'ai' : '',
    materialLabel: trim(question.materialLabel),
    materialTitle: trim(question.materialTitle),
    materialContent: trim(question.materialContent),
    blankCount: type === QUESTION_TYPES.FILL && Array.isArray(answerPayload.answer)
      ? answerPayload.answer.length
      : 0,
    answerOrdered: !!question.answerOrdered,
    caseSensitive: !!question.caseSensitive,
    sort: index
  }
}

function isValidQuestionLegacy(question) {
  if (!trim(question && question.title)) {
    return false
  }

  if (question.type === QUESTION_TYPES.SINGLE) {
    return Array.isArray(question.options) && question.options.length >= 2 && trim(question.answer)
  }

  if (question.type === QUESTION_TYPES.MULTIPLE) {
    return Array.isArray(question.options) && question.options.length >= 2 && Array.isArray(question.answer) && question.answer.length > 0
  }

  if (question.type === QUESTION_TYPES.JUDGE) {
    return trim(question.answer) === '正确' || trim(question.answer) === '错误'
  }

  if (question.type === QUESTION_TYPES.FILL) {
    return Array.isArray(question.answer) && question.answer.length > 0
  }

  return true
}

function isValidQuestion(question) {
  const title = trim(question && question.title)
  const body = strictStripQuestionPrefix(title)

  if (!title || strictIsFragmentTitle(title, question)) {
    return false
  }

  if (question.type === QUESTION_TYPES.SINGLE || question.type === QUESTION_TYPES.MULTIPLE) {
    return Array.isArray(question.options) && question.options.length >= 2 && (strictHasQuestionSignal(title) || body.length >= 6)
  }

  if (question.type === QUESTION_TYPES.FILL) {
    return strictHasQuestionSignal(title) || body.length >= 8
  }

  if (question.type === QUESTION_TYPES.JUDGE) {
    return strictHasQuestionSignal(title) || /\u662f|\u4e3a|\u6709|\u65e0|\u80fd|\u53ef|\u4f1a|\u5e94|\u5c5e\u4e8e|\u4f53\u73b0|\u5305\u542b|\u7b49\u4e8e|\u5927\u4e8e|\u5c0f\u4e8e/.test(body)
  }

  return strictHasQuestionSignal(title) || body.length >= 10
}

function buildPrompt(payload) {
  return [
    '你是一个题库结构化整理助手。',
    '请把下面的原始题目文本整理为标准 JSON。',
    '不要输出 Markdown，不要输出解释，只输出 JSON。',
    'JSON 格式必须为：{"bank":{"name":"...","description":"..."},"questions":[...],"warnings":[]}',
    'questions 中每一项允许字段：type,title,options,answer,analysis,materialLabel,materialTitle,materialContent,answerOrdered,caseSensitive。',
    'type 只允许：single,multiple,judge,fill,essay。',
    '如果无法确定，不要编造过多内容；没有解析可留空。',
    '选择题 options 输出数组，answer 用 A 或 ["A","C"] 这种形式。',
    '判断题 answer 输出 正确 或 错误。',
    '填空题 answer 输出数组。',
    '简答题 answer 输出文字。',
    'BankName: ' + trim(payload.bankName || '导入题库'),
    'SourceType: ' + trim(payload.sourceType || 'text'),
    'FileName: ' + trim(payload.fileName || ''),
    '',
    '原始文本如下：',
    trim(payload.rawText || '')
  ].join('\n')
}

function buildStrictPrompt(payload, candidateBlocks) {
  const rawText = cleanOcrImportText(payload.rawText || '')
  const blocks = Array.isArray(candidateBlocks) ? candidateBlocks : []
  const hasBlocks = blocks.length > 0

  return [
    'You are a strict Chinese question-bank import assistant.',
    'Convert the provided question candidates into standard JSON only. Do not output Markdown or explanations.',
    'JSON format must be: {"bank":{"name":"...","description":"..."},"questions":[...],"warnings":[]}',
    'Each question may contain: type,title,options,answer,analysis,materialLabel,materialTitle,materialContent,answerOrdered,caseSensitive.',
    'Allowed type values: single,multiple,judge,fill,essay.',
    'Rules:',
    '1. Prefer the candidate blocks. In normal cases, one [[BLOCK n]] should become one question.',
    '2. Use typeHint first when it is present. If typeHint conflicts with obvious content, use the content.',
    '3. Choice options must be an array in A-H order. Preserve option text without adding facts.',
    '4. Single answer is "A"; multiple answer is ["A","C"]. If answer is not present, leave it empty.',
    '5. Judge answers must be "正确" or "错误". Fill answers must be an array. Essay answers are plain text.',
    '6. If answer or analysis is not present in source text, leave it empty. Do not generate missing answers or analyses during import.',
    '7. Ignore section headings, page headers, footers, score labels, isolated numbers, isolated words, and answer-key fragments.',
    '8. Do not merge adjacent candidate blocks unless a block is clearly only a continuation of the previous block.',
    'BankName: ' + trim(payload.bankName || '导入题库'),
    'SourceType: ' + trim(payload.sourceType || 'text'),
    'FileName: ' + trim(payload.fileName || ''),
    '',
    hasBlocks ? 'Candidate question blocks:' : 'Source text:',
    hasBlocks ? formatCandidateBlocksForPrompt(blocks) : rawText
  ].join('\n')
}

async function callAiImport(payload) {
  const apiKey = trim(process.env.AI_ANALYSIS_API_KEY)
  const baseUrl = trim(process.env.AI_ANALYSIS_BASE_URL || 'https://api.deepseek.com/chat/completions')
  const model = trim(process.env.AI_IMPORT_MODEL || process.env.AI_ANALYSIS_MODEL || 'deepseek-chat')

  if (!apiKey) {
    throw new Error('AI_ANALYSIS_API_KEY_MISSING')
  }

  const cleanedText = cleanOcrImportText(payload.rawText || '')
  const candidateBlocks = buildCandidateQuestionBlocks(cleanedText)
  const body = JSON.stringify({
    model: model,
    temperature: 0.2,
    response_format: {
      type: 'json_object'
    },
    messages: [{
      role: 'system',
      content: '你是一个严谨的中文题库导入助手，只返回可解析 JSON。'
    }, {
      role: 'user',
      content: buildStrictPrompt(payload, candidateBlocks)
    }]
  })

  const result = await requestJson(baseUrl, {
    Authorization: 'Bearer ' + apiKey
  }, body)

  return {
    aiResult: parseJsonBlock(extractMessageContent(result)),
    candidateBlocks: candidateBlocks
  }
}

exports.main = async function (event) {
  const payload = event && event.payload ? event.payload : {}
  const aiImportResult = await callAiImport(payload)
  const result = aiImportResult.aiResult || {}
  const candidateBlocks = aiImportResult.candidateBlocks || []
  const rawQuestions = Array.isArray(result && result.questions) ? result.questions : []
  let questions = rawQuestions.map(function (item, index) {
    return normalizeQuestion(item || {}, index)
  }).filter(isValidQuestion)
  const fallbackQuestions = buildFallbackQuestionsFromBlocks(candidateBlocks)

  if (fallbackQuestions.length > questions.length) {
    questions = fallbackQuestions
  }

  return {
    bank: {
      name: trim(result && result.bank && result.bank.name) || trim(payload.bankName) || '导入题库',
      description: trim(result && result.bank && result.bank.description)
    },
    questions: questions,
    warnings: Array.isArray(result && result.warnings)
      ? result.warnings.map(trim).filter(Boolean)
      : [],
    meta: {
      usedAi: true,
      fallbackUsed: fallbackQuestions.length > rawQuestions.length,
      candidateBlockCount: candidateBlocks.length
    }
  }
}
