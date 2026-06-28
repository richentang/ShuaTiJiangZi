const cloudService = require('./cloudService')
const storage = require('../utils/storage')

function normalizeBankQuestionCount(bank, questions) {
  return Object.assign({}, bank, {
    questionCount: typeof bank.questionCount === 'number'
      ? bank.questionCount
      : questions.filter(function (question) {
        return question.bankId === bank.id
      }).length
  })
}

function setLocalBanksAndQuestions(banks, questions) {
  const safeBanks = banks || []
  const safeQuestions = questions || []

  storage.saveBanks(safeBanks.map(function (bank) {
    return normalizeBankQuestionCount(bank, safeQuestions)
  }))
  storage.saveQuestions(safeQuestions)

  return {
    banks: safeBanks,
    questions: safeQuestions
  }
}

function mergeLocalBanksAndQuestions(banks, questions) {
  const existingBanks = storage.getBanks()
  const existingQuestions = storage.getQuestions()
  const incomingBanks = banks || []
  const incomingQuestions = questions || []

  const mergedBanks = existingBanks.filter(function (bank) {
    return !incomingBanks.some(function (item) {
      return item.id === bank.id
    })
  }).concat(incomingBanks)

  const mergedQuestions = existingQuestions.filter(function (question) {
    return !incomingQuestions.some(function (item) {
      return item.id === question.id
    })
  }).concat(incomingQuestions)

  return setLocalBanksAndQuestions(mergedBanks, mergedQuestions)
}

function mergeSystemBanks(systemBanks) {
  const incomingBanks = systemBanks || []
  const existingBanks = storage.getBanks()
  const existingQuestions = storage.getQuestions()
  const nextBanks = existingBanks.filter(function (bank) {
    return bank.sourceType !== 'system' && !incomingBanks.some(function (item) {
      return item.id === bank.id
    })
  }).concat(incomingBanks)

  return setLocalBanksAndQuestions(nextBanks, existingQuestions)
}

function getBanks() {
  return cloudService.callFunction('getBanks').then(function (res) {
    const result = res && res.result ? res.result : null
    if (result) {
      const existingBanks = storage.getBanks().filter(function (bank) {
        return bank.sourceType === 'system'
      })
      const existingQuestions = storage.getQuestions().filter(function (question) {
        const bank = existingBanks.find(function (item) {
          return item.id === question.bankId
        })
        return !!bank
      })

      setLocalBanksAndQuestions(
        (result.banks || []).concat(existingBanks),
        (result.questions || []).concat(existingQuestions)
      )
    }
    return result
  })
}

function getSystemBanks() {
  return cloudService.callFunction('getSystemBanks').then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.banks) {
      mergeSystemBanks(result.banks)
    }
    return result
  })
}

function saveBank(bank) {
  return cloudService.callFunction('saveBank', {
    bank: bank || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result && result.banks) {
      setLocalBanksAndQuestions(result.banks, storage.getQuestions())
    }
    return result
  })
}

function deleteBank(bankId) {
  return cloudService.callFunction('deleteBank', {
    bankId: bankId
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result) {
      setLocalBanksAndQuestions(result.banks || [], result.questions || [])
    }
    return result
  })
}

function importQuestions(payload) {
  return cloudService.callFunction('importQuestions', {
    payload: payload || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (result) {
      if (result.replaceBankQuestions && result.bankId) {
        const allQuestions = storage.getQuestions()
        const keptQuestions = allQuestions.filter(function (question) {
          return question.bankId !== result.bankId
        })
        const nextQuestions = keptQuestions.concat(result.questions || [])
        setLocalBanksAndQuestions(result.banks || [], nextQuestions)
      } else {
        setLocalBanksAndQuestions(result.banks || [], result.questions || [])
      }
    }
    return result
  })
}

function generateQuestionAnalyses(payload) {
  return cloudService.callFunction('generateQuestionAnalyses', {
    payload: payload || {}
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function aiImportQuestions(payload) {
  return cloudService.callFunction('aiImportQuestions', {
    payload: payload || {}
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function ocrExtractText(payload) {
  return cloudService.callFunction('ocrExtractText', payload || {}).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function updateQuestionAnalyses(payload) {
  return cloudService.callFunction('updateQuestionAnalyses', {
    payload: payload || {}
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function completeBankAiQuestions(bankId) {
  return cloudService.callFunction('completeBankAiQuestions', {
    bankId: bankId
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

function getQuestionsByBank(bankId) {
  return cloudService.callFunction('getQuestionsByBank', {
    bankId: bankId
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (!result) {
      return null
    }

    mergeLocalBanksAndQuestions(result.banks || [], result.questions || [])
    return result
  })
}

function getQuestionByIds(questionIds) {
  return cloudService.callFunction('getQuestionByIds', {
    questionIds: questionIds || []
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    if (!result) {
      return null
    }

    mergeLocalBanksAndQuestions([], result.questions || [])
    return result
  })
}

function syncAllBanks() {
  return getBanks()
}

module.exports = {
  getBanks: getBanks,
  getSystemBanks: getSystemBanks,
  saveBank: saveBank,
  deleteBank: deleteBank,
  aiImportQuestions: aiImportQuestions,
  ocrExtractText: ocrExtractText,
  generateQuestionAnalyses: generateQuestionAnalyses,
  updateQuestionAnalyses: updateQuestionAnalyses,
  completeBankAiQuestions: completeBankAiQuestions,
  importQuestions: importQuestions,
  getQuestionsByBank: getQuestionsByBank,
  getQuestionByIds: getQuestionByIds,
  syncAllBanks: syncAllBanks
}
