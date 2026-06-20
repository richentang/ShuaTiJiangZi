const { STORAGE_KEYS, DEFAULT_VALUES } = require('../constants/storage')
const bankService = require('./bankService')
const wrongBookService = require('./wrongBookService')
const util = require('../utils/util')

function getStorage(key) {
  try {
    return wx.getStorageSync(key)
  } catch (e) {
    return DEFAULT_VALUES[key]
  }
}

function setStorage(key, data) {
  wx.setStorageSync(key, data)
}

function startQuiz(bankId, options) {
  options = options || {}
  const bank = bankService.getBankById(bankId)

  if (!bank) {
    return null
  }

  return {
    bankId: bank.id,
    bankName: bank.name,
    mode: options.mode || 'bank',
    questions: util.clone(bank.questions || [])
  }
}

function startWrongBookQuiz() {
  const wrongBook = wrongBookService.getWrongBook()
  const questions = wrongBook.map(function (item) {
    const question = util.clone(item.question)
    question._bankId = item.bankId
    question._bankName = item.bankName
    return question
  })

  return {
    bankId: 'wrong',
    bankName: '错题本练习',
    mode: 'wrong',
    questions: questions
  }
}

function saveAnswer(record) {
  const question = record.question
  const sourceBankId = question._bankId || record.bankId
  const judgeResult = record.judgeResult

  if (judgeResult.correct) {
    wrongBookService.removeWrongQuestion(sourceBankId, question.id)
  } else {
    wrongBookService.addWrongQuestion(record)
  }
}

function getHistory() {
  return getStorage(STORAGE_KEYS.HISTORY) || []
}

function saveHistory(result) {
  const history = getHistory()
  history.unshift(result)
  setStorage(STORAGE_KEYS.HISTORY, history)
}

function getLatestHistory() {
  const history = getHistory()
  return history[0] || null
}

function clearHistory() {
  setStorage(STORAGE_KEYS.HISTORY, [])
}

function finishQuiz(session) {
  const answers = session.answers || []
  const total = answers.length
  const correctCount = answers.filter(function (item) {
    return item.judgeResult.correct
  }).length
  const wrongCount = total - correctCount

  const result = {
    id: 'history-' + Date.now(),
    bankId: session.bankId,
    bankName: session.bankName,
    mode: session.mode,
    total: total,
    correctCount: correctCount,
    wrongCount: wrongCount,
    accuracy: total ? Math.round((correctCount / total) * 100) : 0,
    answers: answers,
    createdAt: Date.now()
  }

  saveHistory(result)
  return result
}

module.exports = {
  startQuiz: startQuiz,
  startWrongBookQuiz: startWrongBookQuiz,
  saveAnswer: saveAnswer,
  finishQuiz: finishQuiz,
  getHistory: getHistory,
  saveHistory: saveHistory,
  getLatestHistory: getLatestHistory,
  clearHistory: clearHistory
}
