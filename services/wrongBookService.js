const { STORAGE_KEYS, DEFAULT_VALUES } = require('../constants/storage')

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

function getWrongBook() {
  return getStorage(STORAGE_KEYS.WRONG_BOOK) || []
}

function saveWrongBook(wrongBook) {
  setStorage(STORAGE_KEYS.WRONG_BOOK, wrongBook || [])
}

function addWrongQuestion(record) {
  const wrongBook = getWrongBook()
  const questionId = record.question.id
  const bankId = record.bankId

  const next = wrongBook.filter(function (item) {
    return !(item.bankId === bankId && item.question.id === questionId)
  })

  next.unshift({
    bankId: bankId,
    bankName: record.bankName,
    question: record.question,
    userAnswer: record.userAnswer,
    judgeResult: record.judgeResult,
    createdAt: Date.now()
  })

  saveWrongBook(next)
}

function removeWrongQuestion(bankId, questionId) {
  const next = getWrongBook().filter(function (item) {
    return !(item.bankId === bankId && item.question.id === questionId)
  })
  saveWrongBook(next)
}

function clearWrongBook() {
  saveWrongBook([])
}

function isWrong(bankId, questionId) {
  return getWrongBook().some(function (item) {
    return item.bankId === bankId && item.question.id === questionId
  })
}

module.exports = {
  getWrongBook: getWrongBook,
  saveWrongBook: saveWrongBook,
  addWrongQuestion: addWrongQuestion,
  removeWrongQuestion: removeWrongQuestion,
  clearWrongBook: clearWrongBook,
  isWrong: isWrong
}
