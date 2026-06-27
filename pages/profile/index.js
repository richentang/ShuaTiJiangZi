const storage = require('../../utils/storage')
const personalDataService = require('../../services/personalDataService')

function startOfDay(date) {
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  return target.getTime()
}

function calcTodayMinutes(records) {
  const today = startOfDay(new Date())
  const seconds = records.filter(function (record) {
    return startOfDay(record.answeredAt || 0) === today
  }).reduce(function (total, record) {
    return total + (Number(record.duration) || 0)
  }, 0)

  return Math.ceil(seconds / 60)
}

function calcAccuracy(records) {
  if (!records.length) {
    return 0
  }

  const correctCount = records.filter(function (record) {
    return record.isCorrect
  }).length

  return Math.round((correctCount / records.length) * 100)
}

Page({
  data: {
    themeMode: 'day',
    userInfo: null,
    isLoggedIn: false,
    stats: {
      bankCount: 0,
      questionCount: 0,
      recordCount: 0,
      wrongCount: 0,
      favoriteCount: 0,
      todayMinutes: 0,
      accuracy: 0
    },
    settings: {}
  },

  onShow() {
    const themeMode = (storage.getSettings() || {}).themeMode === 'night' ? 'night' : 'day'

    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({
        active: 2,
        themeMode: themeMode
      })
    }

    storage.initStorage()
    this.setData({
      themeMode: themeMode
    })
    if (storage.isLoggedIn()) {
      personalDataService.syncAll().finally(function () {
        this.loadProfile()
      }.bind(this))
      return
    }

    this.loadProfile()
  },

  onPullDownRefresh() {
    if (storage.isLoggedIn()) {
      personalDataService.syncAll().finally(function () {
        this.loadProfile()
        wx.stopPullDownRefresh()
      }.bind(this))
      return
    }

    this.loadProfile()
    wx.stopPullDownRefresh()
  },

  loadProfile() {
    const banks = storage.getBanks()
    const questions = storage.getQuestions()
    const records = storage.getStudyRecords()
    const wrongQuestions = storage.getWrongQuestions()
    const favoriteQuestions = storage.getFavoriteQuestions()

    this.setData({
      themeMode: (storage.getSettings() || {}).themeMode === 'night' ? 'night' : 'day',
      userInfo: storage.getUserProfile(),
      isLoggedIn: storage.isLoggedIn(),
      stats: {
        bankCount: banks.length,
        questionCount: questions.length,
        recordCount: records.length,
        wrongCount: wrongQuestions.length,
        favoriteCount: favoriteQuestions.length,
        todayMinutes: calcTodayMinutes(records),
        accuracy: calcAccuracy(records)
      },
      settings: storage.getSettings()
    })
  },

  goLogin() {
    wx.navigateTo({
      url: '/pages/login/index'
    })
  },

  logout() {
    const page = this

    wx.showModal({
      title: '退出登录',
      content: '将清除当前设备保存的云登录信息，学习数据不会被删除。',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        storage.clearLoginState()
        page.loadProfile()
        wx.showToast({
          title: '已退出',
          icon: 'success'
        })
      }
    })
  },

  goBank() {
    wx.switchTab({
      url: '/pages/bank/index'
    })
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  goReview() {
    wx.navigateTo({
      url: '/pages/review/index'
    })
  },

  goSettings() {
    wx.navigateTo({
      url: '/pages/settings/index'
    })
  },

  clearLocalData() {
    const page = this

    wx.showModal({
      title: '清空本地数据',
      content: '这会删除当前设备上的题库、题目、学习记录、错题和收藏，操作不可恢复。',
      confirmText: '确认清空',
      confirmColor: '#EF4444',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        storage.clearAll()
        page.loadProfile()
        wx.showToast({
          title: '已清空',
          icon: 'success'
        })
      }
    })
  }
})
