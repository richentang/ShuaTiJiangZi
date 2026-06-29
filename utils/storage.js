const STORAGE_KEYS = {
  QUESTION_BANKS: 'QUESTION_BANKS',
  QUESTIONS: 'QUESTIONS',
  STUDY_RECORDS: 'STUDY_RECORDS',
  WRONG_QUESTIONS: 'WRONG_QUESTIONS',
  FAVORITE_QUESTIONS: 'FAVORITE_QUESTIONS',
  APP_SETTINGS: 'APP_SETTINGS',
  RECENT_PRACTICE_BANK_IDS: 'RECENT_PRACTICE_BANK_IDS',
  IMPORT_DRAFT: 'IMPORT_DRAFT',
  USER_PROFILE: 'USER_PROFILE',
  LOGIN_SESSION: 'LOGIN_SESSION'
}

const DEFAULT_SETTINGS = {
  dailyGoalMinutes: 20,
  themeMode: 'day',
  aiImportEnabled: false,
  createdAt: '',
  updatedAt: ''
}

const MOJIBAKE_MARKERS = /[�锟閿鍒璇鏆鏀瑙瀵绛鐧鎴缁闂浠绯娉诲]/;
const MOJIBAKE_REPLACEMENTS = [
  ['鍒锋彁', '刷题'],
  ['棰樺簱', '题库'],
  ['棰樼洰', '题目'],
  ['閫夋嫨', '选择'],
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
  ['浣犵殑绛旀', '你的答'],
  ['鏍囧噯绛旀', '标准答'],
  ['鍙傝€冪瓟妗', '参考答案'],
  ['瑙ｆ瀽', '解析'],
  ['鍏抽敭璇', '关键词'],
  ['缁х画浣滅瓟', '继续作答'],
  ['杩斿洖', '返回'],
  ['缁撴灉', '结果'],
  ['缁冧範', '练习'],
  ['瀹屾垚', '完成'],
  ['鐧诲綍', '登录'],
  ['寰俊', '微信'],
  ['璐﹀彿', '账号']
]

function now() {
  return Date.now()
}

function createId(prefix) {
  return prefix + '_' + now() + '_' + Math.floor(Math.random() * 10000)
}

function clone(data) {
  return JSON.parse(JSON.stringify(data))
}

function shouldRepairText(value) {
  return typeof value === 'string' && MOJIBAKE_MARKERS.test(value)
}

function repairMojibakeText(value) {
  if (!shouldRepairText(value)) {
    return value
  }

  let repaired = String(value)
  MOJIBAKE_REPLACEMENTS.forEach(function (entry) {
    repaired = repaired.split(entry[0]).join(entry[1])
  })

  return repaired
}

function repairMojibakeDeep(value) {
  if (Array.isArray(value)) {
    return value.map(repairMojibakeDeep)
  }

  if (value && typeof value === 'object') {
    return Object.keys(value).reduce(function (result, key) {
      result[key] = repairMojibakeDeep(value[key])
      return result
    }, {})
  }

  return repairMojibakeText(value)
}

function repairStoredData(value) {
  return repairMojibakeDeep(value)
}

function get(key, fallback) {
  const value = wx.getStorageSync(key)
  if (value === '' || value === undefined || value === null) {
    return clone(fallback)
  }
  return repairMojibakeDeep(value)
}

function set(key, value) {
  const repairedValue = repairMojibakeDeep(value)
  wx.setStorageSync(key, repairedValue)
  return repairedValue
}

function remove(key) {
  wx.removeStorageSync(key)
}

function getPersonalDataService() {
  try {
    return require('../services/personalDataService')
  } catch (error) {
    return null
  }
}

function shouldSyncToCloud(options) {
  return !(options && options.skipCloudSync)
}

function clearAll() {
  Object.keys(STORAGE_KEYS).forEach(function (name) {
    remove(STORAGE_KEYS[name])
  })
  initStorage()
}

function initStorage() {
  if (!wx.getStorageSync(STORAGE_KEYS.QUESTION_BANKS)) {
    set(STORAGE_KEYS.QUESTION_BANKS, [])
  }
  if (!wx.getStorageSync(STORAGE_KEYS.QUESTIONS)) {
    set(STORAGE_KEYS.QUESTIONS, [])
  }
  if (!wx.getStorageSync(STORAGE_KEYS.STUDY_RECORDS)) {
    set(STORAGE_KEYS.STUDY_RECORDS, [])
  }
  if (!wx.getStorageSync(STORAGE_KEYS.WRONG_QUESTIONS)) {
    set(STORAGE_KEYS.WRONG_QUESTIONS, [])
  }
  if (!wx.getStorageSync(STORAGE_KEYS.FAVORITE_QUESTIONS)) {
    set(STORAGE_KEYS.FAVORITE_QUESTIONS, [])
  }
  if (!wx.getStorageSync(STORAGE_KEYS.APP_SETTINGS)) {
    const timestamp = now()
    set(STORAGE_KEYS.APP_SETTINGS, Object.assign({}, DEFAULT_SETTINGS, {
      createdAt: timestamp,
      updatedAt: timestamp
    }))
  }
  if (!wx.getStorageSync(STORAGE_KEYS.RECENT_PRACTICE_BANK_IDS)) {
    set(STORAGE_KEYS.RECENT_PRACTICE_BANK_IDS, [])
  }
}

function getBanks() {
  return get(STORAGE_KEYS.QUESTION_BANKS, [])
}

function saveBanks(banks) {
  return set(STORAGE_KEYS.QUESTION_BANKS, banks || [])
}

function getBankById(bankId) {
  return getBanks().find(function (bank) {
    return bank.id === bankId
  }) || null
}

function upsertBank(bank) {
  const banks = getBanks()
  const timestamp = now()
  const nextBank = Object.assign({}, bank, {
    id: bank.id || createId('bank'),
    createdAt: bank.createdAt || timestamp,
    updatedAt: timestamp,
    questionCount: bank.questionCount || 0,
    category: bank.category || '',
    categoryName: bank.categoryName || '',
    importMode: bank.importMode || '',
    aiCompletionStatus: bank.aiCompletionStatus || '',
    aiCompletionMissingCount: Number(bank.aiCompletionMissingCount) || 0,
    aiCompletionUpdatedAt: bank.aiCompletionUpdatedAt || 0,
    aiCompletionCompletedAt: bank.aiCompletionCompletedAt || 0,
    aiCompletionError: bank.aiCompletionError || ''
  })
  const index = banks.findIndex(function (item) {
    return item.id === nextBank.id
  })

  if (index > -1) {
    banks[index] = Object.assign({}, banks[index], nextBank)
  } else {
    banks.unshift(nextBank)
  }

  saveBanks(banks)
  return nextBank
}

function removeBank(bankId) {
  const removedQuestionIds = getQuestionsByBankId(bankId).map(function (question) {
    return question.id
  })

  saveBanks(getBanks().filter(function (bank) {
    return bank.id !== bankId
  }))
  saveQuestions(getQuestions().filter(function (question) {
    return question.bankId !== bankId
  }))
  saveWrongQuestions(getWrongQuestions().filter(function (item) {
    return item.bankId !== bankId
  }))
  saveFavoriteQuestions(getFavoriteQuestions().filter(function (questionId) {
    return removedQuestionIds.indexOf(questionId) === -1
  }))
  saveRecentPracticeBankIds(getRecentPracticeBankIds().filter(function (id) {
    return id !== bankId
  }))
}

function getQuestions() {
  return get(STORAGE_KEYS.QUESTIONS, [])
}

function saveQuestions(questions) {
  return set(STORAGE_KEYS.QUESTIONS, questions || [])
}

function getQuestionById(questionId) {
  return getQuestions().find(function (question) {
    return String(question.id) === String(questionId)
  }) || null
}

function getQuestionsByBankId(bankId) {
  return getQuestions().filter(function (question) {
    return question.bankId === bankId
  })
}

function saveQuestionsForBank(bankId, questions) {
  const otherQuestions = getQuestions().filter(function (question) {
    return question.bankId !== bankId
  })
  const timestamp = now()
  const normalizedQuestions = (questions || []).map(function (question, index) {
    return Object.assign({}, question, {
      id: question.id || createId('question'),
      bankId: bankId,
      difficulty: question.difficulty || 'normal',
      tags: question.tags || [],
      analysisSource: question.analysis ? (question.analysisSource === 'ai' ? 'ai' : 'manual') : '',
      createdAt: question.createdAt || timestamp,
      sort: question.sort === undefined ? index : question.sort
    })
  })

  saveQuestions(otherQuestions.concat(normalizedQuestions))
  updateBankQuestionCount(bankId)
  return normalizedQuestions
}

function upsertQuestion(question) {
  const questions = getQuestions()
  const timestamp = now()
  const nextQuestion = Object.assign({}, question, {
    id: question.id || createId('question'),
    createdAt: question.createdAt || timestamp,
    difficulty: question.difficulty || 'normal',
    tags: question.tags || [],
    analysisSource: question.analysis ? (question.analysisSource === 'ai' ? 'ai' : 'manual') : ''
  })
  const index = questions.findIndex(function (item) {
    return String(item.id) === String(nextQuestion.id)
  })

  if (index > -1) {
    questions[index] = Object.assign({}, questions[index], nextQuestion)
  } else {
    questions.push(nextQuestion)
  }

  saveQuestions(questions)
  updateBankQuestionCount(nextQuestion.bankId)
  return nextQuestion
}

function updateBankQuestionCount(bankId) {
  const banks = getBanks()
  const index = banks.findIndex(function (bank) {
    return bank.id === bankId
  })

  if (index === -1) {
    return
  }

  banks[index] = Object.assign({}, banks[index], {
    questionCount: getQuestionsByBankId(bankId).length,
    updatedAt: now()
  })
  saveBanks(banks)
}

function getStudyRecords() {
  return get(STORAGE_KEYS.STUDY_RECORDS, [])
}

function saveStudyRecords(records) {
  return set(STORAGE_KEYS.STUDY_RECORDS, records || [])
}

function addStudyRecord(record) {
  const timestamp = now()
  const nextRecord = Object.assign({}, record, {
    id: record.id || createId('record'),
    answeredAt: record.answeredAt || timestamp
  })
  const records = getStudyRecords()
  records.unshift(nextRecord)
  saveStudyRecords(records)

  const personalDataService = getPersonalDataService()
  if (personalDataService && isLoggedIn()) {
    personalDataService.saveStudyRecord(nextRecord).catch(function (error) {
      console.warn('Failed to sync study record', error)
    })
  }

  return nextRecord
}

function getWrongQuestions() {
  return get(STORAGE_KEYS.WRONG_QUESTIONS, [])
}

function saveWrongQuestions(items) {
  return set(STORAGE_KEYS.WRONG_QUESTIONS, items || [])
}

function addWrongQuestion(payload) {
  const items = getWrongQuestions().filter(function (item) {
    return String(item.questionId) !== String(payload.questionId)
  })
  items.unshift(Object.assign({}, payload, {
    questionId: String(payload.questionId),
    updatedAt: now()
  }))
  saveWrongQuestions(items)

  const personalDataService = getPersonalDataService()
  if (personalDataService && isLoggedIn()) {
    personalDataService.syncWrongQuestion('upsert', items[0]).catch(function (error) {
      console.warn('Failed to sync wrong question', error)
    })
  }
}

function removeWrongQuestion(questionId) {
  const normalizedQuestionId = String(questionId || '')
  const currentItem = getWrongQuestions().find(function (item) {
    return String(item.questionId) === normalizedQuestionId
  }) || null

  saveWrongQuestions(getWrongQuestions().filter(function (item) {
    return String(item.questionId) !== normalizedQuestionId
  }))

  const personalDataService = getPersonalDataService()
  if (personalDataService && isLoggedIn() && currentItem) {
    personalDataService.syncWrongQuestion('remove', currentItem).catch(function (error) {
      console.warn('Failed to sync wrong-question removal', error)
    })
  }
}

function getFavoriteQuestions() {
  return get(STORAGE_KEYS.FAVORITE_QUESTIONS, []).map(function (item) {
    return String(item)
  }).filter(Boolean)
}

function saveFavoriteQuestions(questionIds) {
  return set(STORAGE_KEYS.FAVORITE_QUESTIONS, (questionIds || []).map(function (item) {
    return String(item)
  }).filter(Boolean))
}

function isFavorite(questionId) {
  return getFavoriteQuestions().indexOf(String(questionId || '')) > -1
}

function toggleFavorite(questionId) {
  const normalizedQuestionId = String(questionId || '')
  if (!normalizedQuestionId) {
    return false
  }

  const favorites = getFavoriteQuestions()
  const index = favorites.indexOf(normalizedQuestionId)
  const personalDataService = getPersonalDataService()

  if (index > -1) {
    favorites.splice(index, 1)
    saveFavoriteQuestions(favorites)
    if (personalDataService && isLoggedIn()) {
      personalDataService.toggleFavorite(normalizedQuestionId).catch(function (error) {
        console.warn('Failed to sync favorite removal', error)
      })
    }
    return false
  }

  favorites.unshift(normalizedQuestionId)
  saveFavoriteQuestions(favorites)
  if (personalDataService && isLoggedIn()) {
    personalDataService.toggleFavorite(normalizedQuestionId).catch(function (error) {
      console.warn('Failed to sync favorite add', error)
    })
  }
  return true
}

function getSettings() {
  return get(STORAGE_KEYS.APP_SETTINGS, DEFAULT_SETTINGS)
}

function saveSettings(settings, options) {
  const nextSettings = Object.assign({}, getSettings(), settings, {
    updatedAt: now()
  })
  const result = set(STORAGE_KEYS.APP_SETTINGS, nextSettings)

  if (shouldSyncToCloud(options)) {
    const personalDataService = getPersonalDataService()
    if (personalDataService && isLoggedIn()) {
      personalDataService.saveUserSettings(nextSettings).catch(function (error) {
        console.warn('Failed to sync user settings', error)
      })
    }
  }

  return result
}

function getRecentPracticeBankIds() {
  return get(STORAGE_KEYS.RECENT_PRACTICE_BANK_IDS, [])
}

function saveRecentPracticeBankIds(bankIds) {
  return set(STORAGE_KEYS.RECENT_PRACTICE_BANK_IDS, bankIds || [])
}

function recordRecentPracticeBank(bankId) {
  if (!bankId) {
    return getRecentPracticeBankIds()
  }

  const recentIds = getRecentPracticeBankIds().filter(function (item) {
    return item !== bankId
  })
  recentIds.unshift(bankId)
  saveRecentPracticeBankIds(recentIds.slice(0, 20))
  return getRecentPracticeBankIds()
}

function getImportDraft() {
  return get(STORAGE_KEYS.IMPORT_DRAFT, null)
}

function saveImportDraft(draft) {
  return set(STORAGE_KEYS.IMPORT_DRAFT, draft || null)
}

function clearImportDraft() {
  remove(STORAGE_KEYS.IMPORT_DRAFT)
}

function getUserProfile() {
  return get(STORAGE_KEYS.USER_PROFILE, null)
}

function saveUserProfile(profile) {
  return set(STORAGE_KEYS.USER_PROFILE, profile || null)
}

function getLoginSession() {
  return get(STORAGE_KEYS.LOGIN_SESSION, null)
}

function saveLoginSession(session) {
  return set(STORAGE_KEYS.LOGIN_SESSION, session || null)
}

function clearLoginState() {
  remove(STORAGE_KEYS.USER_PROFILE)
  remove(STORAGE_KEYS.LOGIN_SESSION)
}

function isLoggedIn() {
  const profile = getUserProfile()
  const session = getLoginSession()
  return !!(profile && session && session.openid)
}

module.exports = {
  STORAGE_KEYS: STORAGE_KEYS,
  initStorage: initStorage,
  clearAll: clearAll,
  get: get,
  set: set,
  remove: remove,
  createId: createId,
  getBanks: getBanks,
  saveBanks: saveBanks,
  getBankById: getBankById,
  upsertBank: upsertBank,
  removeBank: removeBank,
  getQuestions: getQuestions,
  saveQuestions: saveQuestions,
  getQuestionById: getQuestionById,
  getQuestionsByBankId: getQuestionsByBankId,
  saveQuestionsForBank: saveQuestionsForBank,
  upsertQuestion: upsertQuestion,
  updateBankQuestionCount: updateBankQuestionCount,
  getStudyRecords: getStudyRecords,
  saveStudyRecords: saveStudyRecords,
  addStudyRecord: addStudyRecord,
  getWrongQuestions: getWrongQuestions,
  saveWrongQuestions: saveWrongQuestions,
  addWrongQuestion: addWrongQuestion,
  removeWrongQuestion: removeWrongQuestion,
  getFavoriteQuestions: getFavoriteQuestions,
  saveFavoriteQuestions: saveFavoriteQuestions,
  isFavorite: isFavorite,
  toggleFavorite: toggleFavorite,
  getSettings: getSettings,
  saveSettings: saveSettings,
  getRecentPracticeBankIds: getRecentPracticeBankIds,
  saveRecentPracticeBankIds: saveRecentPracticeBankIds,
  recordRecentPracticeBank: recordRecentPracticeBank,
  getImportDraft: getImportDraft,
  saveImportDraft: saveImportDraft,
  clearImportDraft: clearImportDraft,
  getUserProfile: getUserProfile,
  saveUserProfile: saveUserProfile,
  getLoginSession: getLoginSession,
  saveLoginSession: saveLoginSession,
  clearLoginState: clearLoginState,
  isLoggedIn: isLoggedIn,
  repairStoredData: repairStoredData
}
