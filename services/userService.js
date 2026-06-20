const { STORAGE_KEYS, DEFAULT_VALUES } = require('../constants/storage')
const quizService = require('./quizService')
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

function getSettings() {
  return getStorage(STORAGE_KEYS.SETTINGS) || util.clone(DEFAULT_VALUES.settings)
}

function saveSettings(settings) {
  setStorage(STORAGE_KEYS.SETTINGS, Object.assign({}, DEFAULT_VALUES.settings, settings))
}

function getTodayTimestamp() {
  const now = new Date()
  now.setHours(0, 0, 0, 0)
  return now.getTime()
}

function getTodayDateString() {
  return util.formatDate(new Date())
}

function getStudyTime() {
  const data = getStorage(STORAGE_KEYS.STUDY_TIME) || util.clone(DEFAULT_VALUES.studyTime)
  const today = getTodayDateString()

  if (data.lastStudyDate !== today) {
    data.todayMinutes = 0
    data.lastStudyDate = today
  }

  return data
}

function addStudyMinutes(minutes) {
  const data = getStudyTime()
  data.totalMinutes += minutes
  data.todayMinutes += minutes
  data.lastStudyDate = getTodayDateString()
  setStorage(STORAGE_KEYS.STUDY_TIME, data)
  return data
}

function getStats() {
  const history = quizService.getHistory()
  const wrongBook = wrongBookService.getWrongBook()
  const banks = getStorage(STORAGE_KEYS.BANKS) || []
  const studyTime = getStudyTime()
  const todayStart = getTodayTimestamp()

  const todayRecords = history.filter(function (item) {
    return item.createdAt >= todayStart
  })

  const todayCount = todayRecords.reduce(function (sum, item) {
    return sum + (item.total || 0)
  }, 0)

  const totalCount = history.reduce(function (sum, item) {
    return sum + (item.total || 0)
  }, 0)

  const totalCorrect = history.reduce(function (sum, item) {
    return sum + (item.correctCount || 0)
  }, 0)

  const accuracy = totalCount ? Math.round((totalCorrect / totalCount) * 100) : 0

  const practiceableCount = banks.reduce(function (sum, bank) {
    return sum + (bank.questions || []).length
  }, 0)

  return {
    bankCount: banks.length,
    practiceableCount: practiceableCount,
    todayCount: todayCount,
    totalCount: totalCount,
    accuracy: accuracy,
    wrongCount: wrongBook.length,
    historyCount: history.length,
    todayMinutes: studyTime.todayMinutes || 0,
    totalMinutes: studyTime.totalMinutes || 0
  }
}

function clearAllData() {
  Object.keys(STORAGE_KEYS).forEach(function (key) {
    wx.removeStorageSync(STORAGE_KEYS[key])
  })
}

module.exports = {
  getSettings: getSettings,
  saveSettings: saveSettings,
  getStudyTime: getStudyTime,
  addStudyMinutes: addStudyMinutes,
  getStats: getStats,
  clearAllData: clearAllData
}
