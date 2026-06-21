const cloudService = require('./cloudService')
const storage = require('../utils/storage')

function setLocalStudyRecords(records) {
  storage.saveStudyRecords(records || [])
  return records || []
}

function setLocalFavorites(items) {
  const favoriteIds = (items || []).map(function (item) {
    return item.questionId
  })
  const localFavoriteIds = storage.getFavoriteQuestions()

  if (!favoriteIds.length && localFavoriteIds.length) {
    return localFavoriteIds
  }

  storage.saveFavoriteQuestions(favoriteIds || [])
  return favoriteIds
}

function setLocalWrongQuestions(items) {
  const normalizedItems = (items || []).map(function (item) {
    return Object.assign({}, item, {
      questionId: String(item.questionId)
    })
  })
  const localWrongItems = storage.getWrongQuestions()

  if (!normalizedItems.length && localWrongItems.length) {
    return localWrongItems
  }

  storage.saveWrongQuestions(normalizedItems)
  return normalizedItems
}

function setLocalUserSettings(settings) {
  if (!settings) {
    return storage.getSettings()
  }

  return storage.saveSettings(settings, {
    skipCloudSync: true
  })
}

function saveStudyRecord(record) {
  return cloudService.callFunction('saveStudyRecord', {
    record: record || {}
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function getStudyStats() {
  return cloudService.callFunction('getStudyStats').then(function (res) {
    return res && res.result ? res.result : null
  })
}

function syncStudyRecords() {
  return getStudyStats().then(function (result) {
    if (!result) {
      return null
    }

    setLocalStudyRecords(result.records || [])
    return result
  })
}

function toggleFavorite(questionId) {
  return cloudService.callFunction('toggleFavorite', {
    questionId: questionId
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.favorites) {
      setLocalFavorites(result.favorites)
    }
    return result
  })
}

function getFavorites() {
  return cloudService.callFunction('getFavorites').then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.favorites) {
      setLocalFavorites(result.favorites)
    }
    return result
  })
}

function syncWrongQuestion(action, payload) {
  return cloudService.callFunction('syncWrongQuestion', {
    action: action,
    payload: payload || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.wrongQuestions) {
      setLocalWrongQuestions(result.wrongQuestions)
    }
    return result
  })
}

function getWrongQuestions() {
  return cloudService.callFunction('getWrongQuestions').then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.wrongQuestions) {
      setLocalWrongQuestions(result.wrongQuestions)
    }
    return result
  })
}

function saveUserSettings(settings) {
  return cloudService.callFunction('saveUserSettings', {
    settings: settings || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.settings) {
      setLocalUserSettings(result.settings)
    }
    return result
  })
}

function syncUserSettings() {
  return saveUserSettings(storage.getSettings())
}

function syncAll() {
  if (!storage.isLoggedIn()) {
    return Promise.resolve(null)
  }

  return Promise.allSettled([
    syncStudyRecords(),
    getFavorites(),
    getWrongQuestions(),
    syncUserSettings()
  ])
}

module.exports = {
  saveStudyRecord: saveStudyRecord,
  getStudyStats: getStudyStats,
  syncStudyRecords: syncStudyRecords,
  toggleFavorite: toggleFavorite,
  getFavorites: getFavorites,
  syncWrongQuestion: syncWrongQuestion,
  getWrongQuestions: getWrongQuestions,
  saveUserSettings: saveUserSettings,
  syncUserSettings: syncUserSettings,
  syncAll: syncAll
}
