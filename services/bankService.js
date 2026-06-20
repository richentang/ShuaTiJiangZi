const defaultBanks = require('../data/banks')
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

function initStorage() {
  if (!getStorage(STORAGE_KEYS.BANKS)) {
    setStorage(STORAGE_KEYS.BANKS, util.clone(defaultBanks))
  }

  if (!getStorage(STORAGE_KEYS.WRONG_BOOK)) {
    setStorage(STORAGE_KEYS.WRONG_BOOK, util.clone(DEFAULT_VALUES.wrongBook))
  }

  if (!getStorage(STORAGE_KEYS.HISTORY)) {
    setStorage(STORAGE_KEYS.HISTORY, util.clone(DEFAULT_VALUES.history))
  }

  if (!getStorage(STORAGE_KEYS.SETTINGS)) {
    setStorage(STORAGE_KEYS.SETTINGS, util.clone(DEFAULT_VALUES.settings))
  }

  if (!getStorage(STORAGE_KEYS.FAVORITES)) {
    setStorage(STORAGE_KEYS.FAVORITES, util.clone(DEFAULT_VALUES.favorites))
  }

  if (!getStorage(STORAGE_KEYS.STUDY_TIME)) {
    setStorage(STORAGE_KEYS.STUDY_TIME, util.clone(DEFAULT_VALUES.studyTime))
  }
}

function getBanks() {
  return getStorage(STORAGE_KEYS.BANKS) || []
}

function saveBanks(banks) {
  setStorage(STORAGE_KEYS.BANKS, banks || [])
}

function getBankById(bankId) {
  return getBanks().find(function (bank) {
    return bank.id === bankId
  })
}

function addBank(bank) {
  const banks = getBanks()
  const now = Date.now()
  const newBank = Object.assign({}, bank, {
    id: bank.id || util.generateId('bank'),
    createdAt: bank.createdAt || now,
    updatedAt: now,
    questionCount: (bank.questions || []).length
  })
  banks.unshift(newBank)
  saveBanks(banks)
  return newBank
}

function updateBank(bankId, updater) {
  const banks = getBanks()
  const index = banks.findIndex(function (bank) {
    return bank.id === bankId
  })

  if (index === -1) {
    return null
  }

  const bank = banks[index]
  const updated = Object.assign({}, bank, updater, {
    id: bankId,
    updatedAt: Date.now(),
    questionCount: (updater.questions || bank.questions || []).length
  })
  banks.splice(index, 1, updated)
  saveBanks(banks)
  return updated
}

function deleteBank(bankId) {
  const banks = getBanks().filter(function (bank) {
    return bank.id !== bankId
  })
  saveBanks(banks)
}

function resetDefaultBanks() {
  const banks = util.clone(defaultBanks)
  saveBanks(banks)
  return banks
}

function enrichBank(bank) {
  if (!bank) {
    return bank
  }
  return Object.assign({}, bank, {
    questionCount: (bank.questions || []).length
  })
}

module.exports = {
  initStorage: initStorage,
  getBanks: getBanks,
  saveBanks: saveBanks,
  getBankById: getBankById,
  addBank: addBank,
  updateBank: updateBank,
  deleteBank: deleteBank,
  resetDefaultBanks: resetDefaultBanks,
  enrichBank: enrichBank
}
