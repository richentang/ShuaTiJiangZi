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
    '\nAnswer: ' + answer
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
    'Generate concise Chinese explanations only for questions missing analysis.',
    'Return JSON only, no markdown code fences.',
    'Required format: {"items":[{"index":0,"analysis":"..."}]}.',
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
  const missingQuestions = questions.map(function (question, index) {
    return {
      index: index,
      question: question
    }
  }).filter(function (item) {
    return !trim(item.question && item.question.analysis)
  })

  if (!missingQuestions.length) {
    return {
      questions: questions,
      generatedCount: 0,
      skippedCount: questions.length
    }
  }

  try {
    const generatedItems = await generateAnalysesWithAi(bankName, missingQuestions.map(function (item) {
      return item.question
    }))
    const analysisMap = {}

    generatedItems.forEach(function (item) {
      const itemIndex = Number(item && item.index)
      if (!Number.isNaN(itemIndex) && trim(item && item.analysis)) {
        analysisMap[itemIndex] = trim(item.analysis)
      }
    })

    const nextQuestions = questions.map(function (question, originalIndex) {
      if (trim(question.analysis)) {
        return Object.assign({}, question, {
          analysisSource: question.analysisSource === 'ai' ? 'ai' : 'manual'
        })
      }

      const missingIndex = missingQuestions.findIndex(function (item) {
        return item.index === originalIndex
      })
      const generatedAnalysis = analysisMap[missingIndex]

      if (!generatedAnalysis) {
        return Object.assign({}, question)
      }

      return Object.assign({}, question, {
        analysis: generatedAnalysis,
        analysisSource: 'ai'
      })
    })

    return {
      questions: nextQuestions,
      generatedCount: nextQuestions.filter(function (item) {
        return item.analysisSource === 'ai'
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
