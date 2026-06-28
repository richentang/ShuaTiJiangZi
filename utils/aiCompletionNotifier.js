const storage = require('./storage')

function uniqueIds(ids) {
  const result = []
  ;(ids || []).forEach(function (id) {
    const value = String(id || '')
    if (value && result.indexOf(value) === -1) {
      result.push(value)
    }
  })
  return result
}

function getNotifiedIds() {
  const settings = storage.getSettings() || {}
  return uniqueIds(settings.aiCompletionReadyNotifiedBankIds || [])
}

function getFailedNotifiedIds() {
  const settings = storage.getSettings() || {}
  return uniqueIds(settings.aiCompletionFailedNotifiedBankIds || [])
}

function saveNotifiedIds(ids) {
  storage.saveSettings({
    aiCompletionReadyNotifiedBankIds: uniqueIds(ids)
  }, {
    skipCloudSync: true
  })
}

function saveFailedNotifiedIds(ids) {
  storage.saveSettings({
    aiCompletionFailedNotifiedBankIds: uniqueIds(ids)
  }, {
    skipCloudSync: true
  })
}

function snapshotProcessingBankIds() {
  return uniqueIds((storage.getBanks() || []).filter(function (bank) {
    return bank && bank.aiCompletionStatus === 'processing'
  }).map(function (bank) {
    return bank.id
  }))
}

function notifyReadyBanks(previousProcessingIds) {
  const previousIds = uniqueIds(previousProcessingIds)
  if (!previousIds.length) {
    return []
  }

  const notifiedIds = getNotifiedIds()
  const readyBanks = (storage.getBanks() || []).filter(function (bank) {
    return bank &&
      bank.aiCompletionStatus === 'ready' &&
      previousIds.indexOf(String(bank.id || '')) > -1 &&
      notifiedIds.indexOf(String(bank.id || '')) === -1
  })

  if (!readyBanks.length) {
    const failedNotifiedIds = getFailedNotifiedIds()
    const failedBanks = (storage.getBanks() || []).filter(function (bank) {
      return bank &&
        bank.aiCompletionStatus === 'failed' &&
        previousIds.indexOf(String(bank.id || '')) > -1 &&
        failedNotifiedIds.indexOf(String(bank.id || '')) === -1
    })

    if (!failedBanks.length) {
      return []
    }

    saveFailedNotifiedIds(failedNotifiedIds.concat(failedBanks.map(function (bank) {
      return bank.id
    })))

    wx.showModal({
      title: 'AI 补全未完成',
      content: failedBanks.length === 1
        ? '《' + failedBanks[0].name + '》的答案和解析暂时没有补全成功，完成前还不能刷题。请查看 completeBankAiQuestions 云函数日志后重试。'
        : '有 ' + failedBanks.length + ' 个题库暂时没有补全成功，完成前还不能刷题。请查看 completeBankAiQuestions 云函数日志后重试。',
      showCancel: false,
      confirmText: '知道了'
    })

    return []
  }

  saveNotifiedIds(notifiedIds.concat(readyBanks.map(function (bank) {
    return bank.id
  })))

  const firstBank = readyBanks[0]
  const content = readyBanks.length === 1
    ? '《' + firstBank.name + '》已经 AI 补全完成，现在可以开始刷题了。'
    : '有 ' + readyBanks.length + ' 个题库已经 AI 补全完成，现在可以开始刷题了。'

  wx.showModal({
    title: 'AI 补全完成',
    content: content,
    showCancel: false,
    confirmText: '知道了'
  })

  return readyBanks
}

module.exports = {
  snapshotProcessingBankIds: snapshotProcessingBankIds,
  notifyReadyBanks: notifyReadyBanks
}
