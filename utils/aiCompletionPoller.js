const storage = require('./storage')
const bankCloudService = require('../services/bankCloudService')
const aiCompletionNotifier = require('./aiCompletionNotifier')

const POLL_INTERVAL = 20000
const MAX_POLL_COUNT = 30
const KICK_INTERVAL = 5 * 60 * 1000
const KICK_SETTING_KEY = 'aiCompletionKickTimestamps'

function getProcessingBanks() {
  return (storage.getBanks() || []).filter(function (bank) {
    return bank && bank.aiCompletionStatus === 'processing'
  })
}

function hasProcessingBank() {
  return getProcessingBanks().length > 0
}

function getKickTimestamps() {
  const settings = storage.getSettings() || {}
  return settings[KICK_SETTING_KEY] || {}
}

function saveKickTimestamp(bankId) {
  const timestamps = getKickTimestamps()
  timestamps[bankId] = Date.now()
  storage.saveSettings({
    [KICK_SETTING_KEY]: timestamps
  }, {
    skipCloudSync: true
  })
}

function createPoller(onUpdated) {
  let timer = null
  let running = false
  let pollCount = 0
  let processingSnapshot = []
  let kickedIds = []

  function stop() {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    running = false
    pollCount = 0
    processingSnapshot = []
    kickedIds = []
  }

  function schedule() {
    if (!running) {
      return
    }

    if (!storage.isLoggedIn() || !hasProcessingBank() || pollCount >= MAX_POLL_COUNT) {
      stop()
      return
    }

    timer = setTimeout(runOnce, POLL_INTERVAL)
  }

  function kickProcessingTasks() {
    const timestamps = getKickTimestamps()
    getProcessingBanks().forEach(function (bank) {
      const bankId = String(bank.id || '')
      const lastKickAt = Number(timestamps[bankId] || 0)

      if (!bankId || kickedIds.indexOf(bankId) > -1 || Date.now() - lastKickAt < KICK_INTERVAL) {
        return
      }

      kickedIds.push(bankId)
      saveKickTimestamp(bankId)
      bankCloudService.completeBankAiQuestions(bankId).then(function () {
        return bankCloudService.getBanks()
      }).then(function () {
        if (typeof onUpdated === 'function') {
          onUpdated()
        }
        aiCompletionNotifier.notifyReadyBanks(processingSnapshot)
      }).catch(function (error) {
        console.warn('AI completion kick failed', error)
      })
    })
  }

  function runOnce() {
    if (!running) {
      return
    }

    pollCount += 1
    bankCloudService.getBanks().then(function () {
      if (typeof onUpdated === 'function') {
        onUpdated()
      }
      aiCompletionNotifier.notifyReadyBanks(processingSnapshot)
      if (!hasProcessingBank()) {
        stop()
        return
      }
      kickProcessingTasks()
      schedule()
    }).catch(function (error) {
      console.warn('AI completion polling failed', error)
      schedule()
    })
  }

  function start() {
    if (running || !storage.isLoggedIn() || !hasProcessingBank()) {
      return
    }

    running = true
    pollCount = 0
    processingSnapshot = aiCompletionNotifier.snapshotProcessingBankIds()
    kickProcessingTasks()
    schedule()
  }

  return {
    start: start,
    stop: stop,
    runOnce: runOnce
  }
}

module.exports = {
  createPoller: createPoller
}
