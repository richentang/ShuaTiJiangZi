const aiJudge = require('./aiJudge')

function normalizeFill(value) {
  return String(value || '').replace(/\s+/g, '').toLowerCase()
}

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value
  }
  if (typeof value === 'string' && value.indexOf(',') > -1) {
    return value.split(',').map(function (item) {
      return item.trim()
    }).filter(Boolean)
  }
  return [value]
}

function hasLocalAnswer(question) {
  if (Array.isArray(question.answer)) {
    return question.answer.length > 0
  }
  return question.answer !== undefined && question.answer !== null && String(question.answer) !== ''
}

function judgeSingle(question, userAnswer) {
  const correct = String(userAnswer).toUpperCase() === String(question.answer).toUpperCase()
  return {
    correct: correct,
    analysis: question.analysis || (correct ? '回答正确。' : '回答错误。')
  }
}

function judgeMultiple(question, userAnswer) {
  const correctAnswers = normalizeArray(question.answer).map(function (item) {
    return String(item).toUpperCase()
  }).sort()
  const userAnswers = normalizeArray(userAnswer).map(function (item) {
    return String(item).toUpperCase()
  }).sort()

  const correct = correctAnswers.length === userAnswers.length && correctAnswers.every(function (item, index) {
    return item === userAnswers[index]
  })

  return {
    correct: correct,
    analysis: question.analysis || (correct ? '回答正确。' : '回答错误，正确选项为：' + correctAnswers.join('、'))
  }
}

function judgeJudge(question, userAnswer) {
  const answer = String(question.answer).trim().toLowerCase()
  const input = String(userAnswer).trim().toLowerCase()
  const truthy = ['true', '1', '对', '正确', '是', 'yes']
  const falsy = ['false', '0', '错', '错误', '否', 'no']

  let normalizedAnswer = ''
  if (truthy.indexOf(answer) > -1) {
    normalizedAnswer = 'true'
  } else if (falsy.indexOf(answer) > -1) {
    normalizedAnswer = 'false'
  }

  let normalizedInput = ''
  if (truthy.indexOf(input) > -1) {
    normalizedInput = 'true'
  } else if (falsy.indexOf(input) > -1) {
    normalizedInput = 'false'
  }

  const correct = normalizedAnswer !== '' && normalizedAnswer === normalizedInput
  return {
    correct: correct,
    analysis: question.analysis || (correct ? '回答正确。' : '回答错误。')
  }
}

function judgeFill(question, userAnswer) {
  const answers = Array.isArray(question.answer) ? question.answer : [question.answer]
  const normalizedUserAnswer = normalizeFill(userAnswer)
  const correct = answers.some(function (answer) {
    return normalizeFill(answer) === normalizedUserAnswer
  })

  return {
    correct: correct,
    analysis: question.analysis || (correct ? '回答正确。' : '回答错误，请检查拼写。')
  }
}

function judgeEssay(question, userAnswer) {
  // 第一阶段：简答题仅展示参考答案，不做 AI 判题
  return {
    correct: null,
    isEssay: true,
    analysis: question.analysis || '简答题请对照参考答案自行核对。'
  }
}

function judge(question, userAnswer) {
  if (!question) {
    return {
      correct: false,
      analysis: '题目不存在。'
    }
  }

  if (!hasLocalAnswer(question) && question.aiEnable) {
    const aiResult = aiJudge.mockAiJudge(question, userAnswer)
    return {
      correct: aiResult.correct,
      analysis: aiResult.analysis
    }
  }

  if (question.type === 'single') {
    return judgeSingle(question, userAnswer)
  }

  if (question.type === 'multiple') {
    return judgeMultiple(question, userAnswer)
  }

  if (question.type === 'judge') {
    return judgeJudge(question, userAnswer)
  }

  if (question.type === 'fill') {
    return judgeFill(question, userAnswer)
  }

  if (question.type === 'essay') {
    return judgeEssay(question, userAnswer)
  }

  return {
    correct: false,
    analysis: '暂不支持该题型。'
  }
}

module.exports = {
  judge: judge
}
