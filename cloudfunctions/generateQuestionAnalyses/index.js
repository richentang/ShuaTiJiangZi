const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

function trim(value) {
  return String(value || '').trim()
}

function normalizeOptions(options) {
  return Array.isArray(options) ? options.filter(Boolean).map(function (item) {
    return String(item)
  }) : []
}

function extractOptionLetters(value) {
  const text = trim(Array.isArray(value) ? value.join('') : value).toUpperCase()
  const matches = text.match(/[A-H]/g) || []
  const letters = []

  matches.forEach(function (letter) {
    if (letters.indexOf(letter) === -1) {
      letters.push(letter)
    }
  })

  return letters
}

function normalizeJudgeAnswer(value) {
  const text = trim(value).toLowerCase()

  if (['正确', '对', '√', 'true', 't', 'yes', 'y', '1', 'v'].indexOf(text) > -1) {
    return '正确'
  }

  if (['错误', '错', '×', 'x', 'false', 'f', 'no', 'n', '0'].indexOf(text) > -1) {
    return '错误'
  }

  return ''
}

function splitBlankAnswers(value) {
  if (Array.isArray(value)) {
    return value.map(trim).filter(Boolean)
  }

  return trim(value)
    .split(/(?:\s*[|｜/、,，;；]\s*|\n+)/)
    .map(trim)
    .filter(Boolean)
}

function hasReferenceAnswer(question) {
  if (!question) {
    return false
  }

  const answer = question.answer
  if (Array.isArray(answer)) {
    return answer.map(trim).filter(Boolean).length > 0
  }

  return !!trim(answer || question.answerText)
}

function buildAnswerText(answer, type) {
  if (Array.isArray(answer)) {
    if (type === 'multiple') {
      return answer.join('、')
    }

    if (type === 'fill') {
      return answer.join(answer.length > 1 ? ' | ' : ' / ')
    }

    return answer.join(' / ')
  }

  return trim(answer)
}

function normalizeGeneratedAnswer(question, rawAnswer) {
  const type = trim(question && question.type)
  const source = rawAnswer === undefined || rawAnswer === null ? '' : rawAnswer

  if (type === 'single') {
    const letters = extractOptionLetters(source)
    return letters.length ? letters[0] : ''
  }

  if (type === 'multiple') {
    return extractOptionLetters(source)
  }

  if (type === 'judge') {
    return normalizeJudgeAnswer(source)
  }

  if (type === 'fill') {
    return splitBlankAnswers(source)
  }

  if (Array.isArray(source)) {
    return source.map(trim).filter(Boolean).join(' / ')
  }

  return trim(source)
}

function buildQuestionPrompt(question, index) {
  const answer = Array.isArray(question.answer)
    ? question.answer.join(', ')
    : String(question.answerText || question.answer || '')
  const options = normalizeOptions(question.options)
  const optionText = options.length ? '\nOptions:\n' + options.join('\n') : ''
  const materialText = trim(question.materialContent)
    ? '\nMaterial:\n' + trim(question.materialContent)
    : ''

  return [
    'Question #' + (index + 1),
    'Type: ' + trim(question.typeLabel || question.type || 'question'),
    'Title: ' + trim(question.title),
    optionText,
    materialText,
    '\nCurrent answer: ' + (answer || '[missing]')
  ].join('')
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

async function generateAnalysesWithAi(bankName, questions) {
  const apiKey = trim(process.env.AI_ANALYSIS_API_KEY)
  const baseUrl = trim(process.env.AI_ANALYSIS_BASE_URL || 'https://api.deepseek.com/chat/completions')
  const model = trim(process.env.AI_ANALYSIS_MODEL || 'deepseek-chat')

  if (!apiKey) {
    throw new Error('AI_ANALYSIS_API_KEY_MISSING')
  }

  const prompt = [
    'You are a question explanation assistant.',
    'Generate missing reference answers and concise Chinese explanations for the given questions.',
    'Return JSON only, no markdown code fences.',
    'Required format: {"items":[{"index":0,"answer":"...","answerText":"...","analysis":"..."}]}.',
    'If a question already has a current answer, keep the same answer and focus on analysis.',
    'If current answer is [missing], infer the best reference answer from the title, options and material.',
    'For single choice, answer must be one letter like "A".',
    'For multiple choice, answer must be letters like "A,C,D".',
    'For judge questions, answer must be "正确" or "错误".',
    'For fill questions, answer can be separated with " | " for multiple blanks.',
    'For essay questions, answer should be a concise reference answer.',
    'Keep each analysis to 1-3 short Chinese sentences.',
    'If it is a choice question, explain why the correct answer is right.',
    'Bank name: ' + trim(bankName || 'Imported Bank'),
    '',
    questions.map(function (question, index) {
      return buildQuestionPrompt(question, index)
    }).join('\n\n')
  ].join('\n')

  const body = JSON.stringify({
    model: model,
    temperature: 0.4,
    response_format: {
      type: 'json_object'
    },
    messages: [{
      role: 'system',
      content: 'You are a rigorous assistant that writes Chinese question explanations.'
    }, {
      role: 'user',
      content: prompt
    }]
  })

  const result = await requestJson(baseUrl, {
    Authorization: 'Bearer ' + apiKey
  }, body)

  const content = extractMessageContent(result)
  const parsed = JSON.parse(content || '{"items":[]}')
  return Array.isArray(parsed.items) ? parsed.items : []
}

exports.main = async function (event) {
  const payload = event && event.payload ? event.payload : {}
  const bankName = payload.bankName || ''
  const questions = Array.isArray(payload.questions) ? payload.questions : []
  const questionsNeedingAi = questions.map(function (question, index) {
    return {
      index: index,
      question: question
    }
  }).filter(function (item) {
    return !trim(item.question && item.question.analysis) || !hasReferenceAnswer(item.question)
  })

  if (!questionsNeedingAi.length) {
    return {
      questions: questions,
      generatedCount: 0,
      skippedCount: questions.length
    }
  }

  try {
    const generatedItems = await generateAnalysesWithAi(bankName, questionsNeedingAi.map(function (item) {
      return item.question
    }))
    const generatedMap = {}

    generatedItems.forEach(function (item) {
      const itemIndex = Number(item && item.index)
      if (!Number.isNaN(itemIndex)) {
        generatedMap[itemIndex] = item || {}
      }
    })

    const nextQuestions = questions.map(function (question, originalIndex) {
      const missingIndex = questionsNeedingAi.findIndex(function (item) {
        return item.index === originalIndex
      })
      const generatedItem = generatedMap[missingIndex] || {}
      const generatedAnalysis = trim(generatedItem.analysis)
      const hasAnswer = hasReferenceAnswer(question)
      const generatedAnswer = hasAnswer ? question.answer : normalizeGeneratedAnswer(question, generatedItem.answer || generatedItem.answerText)
      const generatedHasAnswer = Array.isArray(generatedAnswer)
        ? generatedAnswer.length > 0
        : !!trim(generatedAnswer)

      if (missingIndex === -1) {
        return Object.assign({}, question, {
          analysisSource: trim(question.analysis)
            ? (question.analysisSource === 'ai' ? 'ai' : 'manual')
            : ''
        })
      }

      const patch = {}

      if (!trim(question.analysis) && generatedAnalysis) {
        patch.analysis = generatedAnalysis
        patch.analysisSource = 'ai'
      } else if (trim(question.analysis)) {
        patch.analysisSource = question.analysisSource === 'ai' ? 'ai' : 'manual'
      }

      if (!hasAnswer && generatedHasAnswer) {
        patch.answer = generatedAnswer
        patch.answerText = buildAnswerText(generatedAnswer, trim(question.type))
        if (trim(question.type) === 'fill') {
          patch.blankCount = Array.isArray(generatedAnswer) ? generatedAnswer.length : 1
        }
      }

      return Object.assign({}, question, patch)
    })

    return {
      questions: nextQuestions,
      generatedCount: nextQuestions.filter(function (item) {
        return item.analysisSource === 'ai'
      }).length,
      generatedAnswerCount: nextQuestions.filter(function (item, index) {
        return !hasReferenceAnswer(questions[index]) && hasReferenceAnswer(item)
      }).length
    }
  } catch (error) {
    return {
      questions: questions,
      generatedCount: 0,
      errorMessage: error.message || 'AI_GENERATE_FAILED'
    }
  }
}
