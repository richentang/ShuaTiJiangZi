const cloud = require('wx-server-sdk')
const https = require('https')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function hasReferenceAnswer(question) {
  if (!question) {
    return false
  }

  if (Array.isArray(question.answer)) {
    return question.answer.map(trim).filter(Boolean).length > 0
  }

  return !!trim(question.answer || question.answerText)
}

function needsCompletion(question) {
  return !hasReferenceAnswer(question) && !trim(question && question.analysis)
}

function mapDocToQuestion(item) {
  return {
    id: item.questionId,
    bankId: item.bankId,
    type: item.type,
    typeLabel: item.typeLabel || '',
    title: item.stem,
    options: item.options || [],
    answer: item.answer,
    answerText: item.answerText || '',
    analysis: item.analysis || '',
    analysisSource: item.analysisSource || '',
    materialLabel: item.materialLabel || '',
    materialTitle: item.materialTitle || '',
    materialContent: item.materialContent || '',
    blankCount: Number(item.blankCount) || 0,
    answerOrdered: !!item.answerOrdered,
    caseSensitive: !!item.caseSensitive
  }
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

function normalizeGeneratedAnswer(question, rawAnswer) {
  const type = trim(question && question.type)

  if (type === 'single') {
    const letters = extractOptionLetters(rawAnswer)
    return letters.length ? letters[0] : ''
  }

  if (type === 'multiple') {
    return extractOptionLetters(rawAnswer)
  }

  if (type === 'judge') {
    return normalizeJudgeAnswer(rawAnswer)
  }

  if (type === 'fill') {
    return splitBlankAnswers(rawAnswer)
  }

  if (Array.isArray(rawAnswer)) {
    return rawAnswer.map(trim).filter(Boolean).join(' / ')
  }

  return trim(rawAnswer)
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

function normalizeOptions(options) {
  return Array.isArray(options) ? options.filter(Boolean).map(function (item) {
    return String(item)
  }) : []
}

function buildQuestionPrompt(question, index) {
  const answer = Array.isArray(question.answer)
    ? question.answer.join(', ')
    : String(question.answerText || question.answer || '')
  const optionText = normalizeOptions(question.options).length
    ? '\nOptions:\n' + normalizeOptions(question.options).join('\n')
    : ''
  const materialText = trim(question.materialContent)
    ? '\nMaterial:\n' + trim(question.materialContent)
    : ''

  return [
    'Question #' + (index + 1),
    'Type: ' + trim(question.typeLabel || question.type || 'question'),
    'Title: ' + trim(question.title),
    optionText,
    materialText,
    '\nCurrent answer: ' + (answer || '[missing]'),
    'Current analysis: ' + (trim(question.analysis) || '[missing]')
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

        resolve(JSON.parse(raw))
      })
    })

    request.on('error', reject)
    request.write(body)
    request.end()
  })
}

function extractMessageContent(result) {
  const choice = result && Array.isArray(result.choices) ? result.choices[0] : null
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

function parseJsonObject(text) {
  const raw = trim(text).replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim()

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

async function generateCompletions(bankName, questions) {
  const apiKey = trim(process.env.AI_ANALYSIS_API_KEY)
  const baseUrl = trim(process.env.AI_ANALYSIS_BASE_URL || 'https://api.deepseek.com/chat/completions')
  const model = trim(process.env.AI_ANALYSIS_MODEL || 'deepseek-chat')

  if (!apiKey) {
    throw new Error('AI_ANALYSIS_API_KEY_MISSING')
  }

  const prompt = [
    'You are a rigorous Chinese question-answer assistant.',
    'Complete missing reference answers and missing Chinese analyses for these imported questions.',
    'Return JSON only, no markdown fences.',
    'Required format: {"items":[{"index":0,"answer":"...","answerText":"...","analysis":"..."}]}.',
    'If the current answer exists, keep it and only complete analysis if missing.',
    'If the current analysis exists, keep it and only complete answer if missing.',
    'For single choice, answer must be one letter like "A".',
    'For multiple choice, answer must be letters like "A,C,D".',
    'For judge questions, answer must be "正确" or "错误".',
    'For fill questions, separate multiple blanks with " | ".',
    'Keep analysis concise, 1-3 Chinese sentences.',
    'Bank name: ' + trim(bankName || 'Imported Bank'),
    '',
    questions.map(buildQuestionPrompt).join('\n\n')
  ].join('\n')

  const body = JSON.stringify({
    model: model,
    temperature: 0.3,
    response_format: {
      type: 'json_object'
    },
    messages: [{
      role: 'system',
      content: 'You complete missing answers and analyses for Chinese question banks.'
    }, {
      role: 'user',
      content: prompt
    }]
  })

  const result = await requestJson(baseUrl, {
    Authorization: 'Bearer ' + apiKey
  }, body)
  const parsed = parseJsonObject(extractMessageContent(result) || '{"items":[]}')
  return Array.isArray(parsed.items) ? parsed.items : []
}

async function markBank(bankDoc, status, patch) {
  await banksCollection.doc(bankDoc._id).update({
    data: Object.assign({
      aiCompletionStatus: status,
      aiCompletionUpdatedAt: Date.now(),
      updatedAt: Date.now()
    }, patch || {})
  })
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const bankId = trim(event && event.bankId)

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  const bankResult = await banksCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).limit(1).get()
  const bankDoc = bankResult.data && bankResult.data[0]

  if (!bankDoc) {
    throw new Error('BANK_NOT_FOUND')
  }

  await markBank(bankDoc, 'processing', {
    aiCompletionError: ''
  })

  try {
    const questionResult = await questionsCollection.where({
      ownerOpenId: wxContext.OPENID,
      bankId: bankId
    }).orderBy('sort', 'asc').get()
    const questionDocs = questionResult.data || []
    const targets = questionDocs.map(function (doc, index) {
      return {
        doc: doc,
        index: index,
        question: mapDocToQuestion(doc)
      }
    }).filter(function (item) {
      return needsCompletion(item.question)
    })

    if (!targets.length) {
      await markBank(bankDoc, 'ready', {
        aiCompletionMissingCount: 0,
        aiCompletionCompletedAt: Date.now(),
        aiCompletionError: ''
      })
      return {
        status: 'ready',
        updatedCount: 0,
        missingCount: 0
      }
    }

    const generatedItems = await generateCompletions(bankDoc.name, targets.map(function (item) {
      return item.question
    }))
    const generatedMap = {}
    generatedItems.forEach(function (item) {
      const index = Number(item && item.index)
      if (!Number.isNaN(index)) {
        generatedMap[index] = item || {}
      }
    })

    let updatedCount = 0
    let stillMissingCount = 0

    for (let index = 0; index < targets.length; index += 1) {
      const target = targets[index]
      const current = target.question
      const generated = generatedMap[index] || {}
      const patch = {}

      if (!hasReferenceAnswer(current)) {
        const answer = normalizeGeneratedAnswer(current, generated.answer || generated.answerText)
        const hasAnswer = Array.isArray(answer) ? answer.length > 0 : !!trim(answer)
        if (hasAnswer) {
          patch.answer = answer
          patch.answerText = buildAnswerText(answer, current.type)
          if (current.type === 'fill') {
            patch.blankCount = Array.isArray(answer) ? answer.length : 1
          }
        }
      }

      if (!trim(current.analysis) && trim(generated.analysis)) {
        patch.analysis = trim(generated.analysis)
        patch.analysisSource = 'ai'
      }

      const nextQuestion = Object.assign({}, current, patch)
      if (needsCompletion(nextQuestion)) {
        stillMissingCount += 1
      }

      if (Object.keys(patch).length) {
        patch.updatedAt = Date.now()
        await questionsCollection.doc(target.doc._id).update({
          data: patch
        })
        updatedCount += 1
      }
    }

    await markBank(bankDoc, stillMissingCount ? 'failed' : 'ready', {
      aiCompletionMissingCount: stillMissingCount,
      aiCompletionCompletedAt: stillMissingCount ? 0 : Date.now(),
      aiCompletionError: stillMissingCount ? 'AI_COMPLETION_INCOMPLETE' : ''
    })

    return {
      status: stillMissingCount ? 'failed' : 'ready',
      updatedCount: updatedCount,
      missingCount: stillMissingCount
    }
  } catch (error) {
    await markBank(bankDoc, 'failed', {
      aiCompletionError: error.message || 'AI_COMPLETION_FAILED'
    })
    throw error
  }
}
