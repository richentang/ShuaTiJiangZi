const storage = require('../../utils/storage')
const personalDataService = require('../../services/personalDataService')
const bankCloudService = require('../../services/bankCloudService')
const aiCompletionNotifier = require('../../utils/aiCompletionNotifier')
const aiCompletionPoller = require('../../utils/aiCompletionPoller')

function startOfDay(date) {
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  return target.getTime()
}

function getWeekDays() {
  const today = new Date()
  const day = today.getDay() || 7
  const monday = new Date(today)
  monday.setDate(today.getDate() - day + 1)
  monday.setHours(0, 0, 0, 0)

  const labels = ['一', '二', '三', '四', '五', '六', '日']
  return labels.map(function (label, index) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return {
      label: label,
      time: startOfDay(date),
      checked: false,
      today: startOfDay(date) === startOfDay(today)
    }
  })
}

function sumTodayMinutes(records) {
  const today = startOfDay(new Date())
  const duration = records.filter(function (record) {
    return startOfDay(record.answeredAt || 0) === today
  }).reduce(function (total, record) {
    return total + (Number(record.duration) || 0)
  }, 0)

  return Math.ceil(duration / 60)
}

function getFavoriteCount() {
  return storage.getFavoriteQuestions().length
}

function getBankCount(bank, questions) {
  return bank.questionCount || questions.filter(function (question) {
    return question.bankId === bank.id
  }).length
}

function getMenuMetrics() {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 20

  let menuButton = null
  if (wx.getMenuButtonBoundingClientRect) {
    menuButton = wx.getMenuButtonBoundingClientRect()
  }

  if (!menuButton || !menuButton.width) {
    const navBarHeight = statusBarHeight + 88
    return {
      statusBarHeight: statusBarHeight,
      navBarHeight: navBarHeight,
      navContentHeight: 88,
      navSideWidth: 160
    }
  }

  const navContentHeight = menuButton.height + (menuButton.top - statusBarHeight) * 2
  return {
    statusBarHeight: statusBarHeight,
    navBarHeight: statusBarHeight + navContentHeight,
    navContentHeight: navContentHeight,
    navSideWidth: Math.max(132, Math.round(systemInfo.windowWidth - menuButton.left) * 2)
  }
}

Page({
  data: {
    themeMode: 'day',
    notice: '刷题匠让每一道题都帮你拿分，题库、收藏和错题都会自动接上。',
    recentBank: null,
    hasBank: false,
    activeRecentTab: 'recent',
    recentList: [],
    importList: [],
    weekDays: [],
    actionSheetVisible: false,
    actionSheetActions: [],
    actionTarget: null,
    statusBarHeight: 20,
    navBarHeight: 108,
    navContentHeight: 88,
    navSideWidth: 160,
    stats: {
      bankCount: 0,
      practiceableCount: 0,
      reviewCount: 0,
      favoriteCount: 0,
      todayMinutes: 0
    }
  },

  onLoad() {
    this.setData(getMenuMetrics())
  },

  onShow() {
    const settings = storage.getSettings() || {}
    const themeMode = settings.themeMode === 'night' ? 'night' : 'day'

    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({
        active: 0,
        themeMode: themeMode
      })
    }

    storage.initStorage()
    this.setData({
      themeMode: themeMode
    })
    if (storage.isLoggedIn()) {
      const processingSnapshot = aiCompletionNotifier.snapshotProcessingBankIds()
      Promise.allSettled([
        personalDataService.syncAll(),
        bankCloudService.getBanks()
      ]).finally(function () {
        this.loadHomeData()
        aiCompletionNotifier.notifyReadyBanks(processingSnapshot)
        this.startAiCompletionPoller()
      }.bind(this))
      return
    }

    this.loadHomeData()
    this.startAiCompletionPoller()
  },

  onHide() {
    this.stopAiCompletionPoller()
  },

  onUnload() {
    this.stopAiCompletionPoller()
  },

  onPullDownRefresh() {
    if (storage.isLoggedIn()) {
      const processingSnapshot = aiCompletionNotifier.snapshotProcessingBankIds()
      Promise.allSettled([
        personalDataService.syncAll(),
        bankCloudService.getBanks()
      ]).finally(function () {
        this.loadHomeData()
        aiCompletionNotifier.notifyReadyBanks(processingSnapshot)
        this.startAiCompletionPoller()
        wx.stopPullDownRefresh()
      }.bind(this))
      return
    }

    this.loadHomeData()
    wx.stopPullDownRefresh()
  },

  loadHomeData() {
    const banks = storage.getBanks()
    const questions = storage.getQuestions()
    const records = storage.getStudyRecords()
    const wrongQuestions = storage.getWrongQuestions()
    const weekDays = getWeekDays()
    const userBanks = banks.filter(function (bank) {
      return bank.sourceType !== 'system'
    })
    const importList = userBanks.map(function (bank) {
      const repairedBank = storage.repairStoredData(bank)
      return {
        id: repairedBank.id,
        name: repairedBank.name,
        sourceType: repairedBank.sourceType || 'user',
        aiCompletionStatus: repairedBank.aiCompletionStatus || '',
        count: getBankCount(bank, questions)
      }
    })
    const recentList = storage.getRecentPracticeBankIds().map(function (bankId) {
      const bank = banks.find(function (item) {
        return item.id === bankId
      })
      if (!bank) {
        return null
      }

      const repairedBank = storage.repairStoredData(bank)

      return {
        id: repairedBank.id,
        name: repairedBank.name,
        sourceType: repairedBank.sourceType || 'user',
        aiCompletionStatus: repairedBank.aiCompletionStatus || '',
        count: getBankCount(bank, questions)
      }
    }).filter(Boolean)

    records.forEach(function (record) {
      const recordDay = startOfDay(record.answeredAt || 0)
      const target = weekDays.find(function (item) {
        return item.time === recordDay
      })
      if (target) {
        target.checked = true
      }
    })

    const recentBank = recentList.length
      ? recentList[0]
      : (importList.length ? importList[0] : null)

    this.setData({
      recentBank: recentBank,
      hasBank: !!recentBank,
      weekDays: weekDays,
      recentList: recentList,
      importList: importList,
      stats: {
        bankCount: userBanks.length,
        practiceableCount: questions.length,
        reviewCount: wrongQuestions.length,
        favoriteCount: getFavoriteCount(),
        todayMinutes: sumTodayMinutes(records)
      }
    })
  },

  startAiCompletionPoller() {
    if (!this.aiCompletionPoller) {
      this.aiCompletionPoller = aiCompletionPoller.createPoller(function () {
        this.loadHomeData()
      }.bind(this))
    }

    this.aiCompletionPoller.start()
  },

  stopAiCompletionPoller() {
    if (this.aiCompletionPoller) {
      this.aiCompletionPoller.stop()
    }
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  goBank() {
    wx.switchTab({
      url: '/pages/bank/index'
    })
  },

  goReview() {
    wx.navigateTo({
      url: '/pages/review/index'
    })
  },

  goProfile() {
    wx.switchTab({
      url: '/pages/profile/index'
    })
  },

  goFavorites() {
    wx.navigateTo({
      url: '/pages/favorites/index'
    })
  },

  viewAllRecent() {
    this.setData({
      activeRecentTab: 'import'
    })
  },

  switchRecentTab(event) {
    this.setData({
      activeRecentTab: event.currentTarget.dataset.tab
    })
  },

  openRecentActions(event) {
    const dataset = event.currentTarget.dataset
    const mode = dataset.mode
    const item = {
      id: dataset.id,
      name: dataset.name
    }

    this.setData({
      actionSheetVisible: true,
      actionTarget: {
        mode: mode,
        item: item
      },
      actionSheetActions: [
        {
          name: mode === 'recent' ? '移出最近使用' : '删除题库',
          color: '#8B1E22'
        }
      ]
    })
  },

  closeRecentActions() {
    this.setData({
      actionSheetVisible: false,
      actionTarget: null
    })
  },

  onRecentActionSelect() {
    const actionTarget = this.data.actionTarget
    this.closeRecentActions()

    if (!actionTarget || !actionTarget.item) {
      return
    }

    const mockEvent = {
      currentTarget: {
        dataset: {
          id: actionTarget.item.id
        }
      }
    }

    if (actionTarget.mode === 'recent') {
      this.removeRecentBank(mockEvent)
      return
    }

    this.deleteBank(mockEvent)
  },

  removeRecentBank(event) {
    const bankId = event.currentTarget.dataset.id
    const nextIds = storage.getRecentPracticeBankIds().filter(function (id) {
      return id !== bankId
    })

    storage.saveRecentPracticeBankIds(nextIds)
    this.loadHomeData()
    wx.showToast({
      title: '已移出',
      icon: 'success'
    })
  },

  deleteBank(event) {
    const bankId = event.currentTarget.dataset.id
    const page = this

    wx.showModal({
      title: '删除题库',
      content: '题库和题目会一起删除，是否继续？',
      confirmColor: '#8B1E22',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        if (storage.isLoggedIn()) {
          bankCloudService.deleteBank(bankId).finally(function () {
            page.loadHomeData()
            wx.showToast({
              title: '已删除',
              icon: 'success'
            })
          })
          return
        }

        storage.removeBank(bankId)
        page.loadHomeData()
        wx.showToast({
          title: '已删除',
          icon: 'success'
        })
      }
    })
  },

  startPractice(event) {
    const bankId = event && event.currentTarget && event.currentTarget.dataset.id
    const targetBankId = bankId || (this.data.recentBank && this.data.recentBank.id)
    const bank = (storage.getBanks() || []).find(function (item) {
      return item.id === targetBankId
    })

    if (!this.data.hasBank) {
      this.goUpload()
      return
    }

    if (bank && bank.aiCompletionStatus === 'processing') {
      wx.showToast({
        title: 'AI正在补全答案和解析，请稍后再刷题',
        icon: 'none'
      })
      return
    }

    if (bank && bank.aiCompletionStatus === 'failed') {
      wx.showToast({
        title: 'AI补全未完成，暂不能刷题',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?bankId=' + targetBankId
    })
  }
})
