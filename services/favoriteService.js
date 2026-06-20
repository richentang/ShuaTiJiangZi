const { STORAGE_KEYS, DEFAULT_VALUES } = require('../constants/storage')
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

function getFavorites() {
  return getStorage(STORAGE_KEYS.FAVORITES) || []
}

function saveFavorites(favorites) {
  setStorage(STORAGE_KEYS.FAVORITES, favorites || [])
}

function getFavoriteKey(bankId, questionId) {
  return bankId + '::' + questionId
}

function addFavorite(record) {
  const favorites = getFavorites()
  const key = getFavoriteKey(record.bankId, record.question.id)

  if (favorites.some(function (item) {
    return item.key === key
  })) {
    return false
  }

  favorites.unshift({
    key: key,
    bankId: record.bankId,
    bankName: record.bankName,
    question: util.clone(record.question),
    createdAt: Date.now()
  })

  saveFavorites(favorites)
  return true
}

function removeFavorite(bankId, questionId) {
  const key = getFavoriteKey(bankId, questionId)
  const favorites = getFavorites().filter(function (item) {
    return item.key !== key
  })
  saveFavorites(favorites)
}

function isFavorite(bankId, questionId) {
  const key = getFavoriteKey(bankId, questionId)
  return getFavorites().some(function (item) {
    return item.key === key
  })
}

function clearFavorites() {
  saveFavorites([])
}

module.exports = {
  getFavorites: getFavorites,
  saveFavorites: saveFavorites,
  addFavorite: addFavorite,
  removeFavorite: removeFavorite,
  isFavorite: isFavorite,
  clearFavorites: clearFavorites
}
