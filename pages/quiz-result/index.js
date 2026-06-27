const storage = require('../../utils/storage')

function getRestartUrl(summary) {
  if (!summary) {
    return '/pages/bank/index'
  }

  if (summary.mode === 'wrong') {
    return '/pages/quiz/index?mode=wrong'
  }

  if (summary.mode === 'favorite') {
    return '/pages/quiz/index?mode=favorite'
  }

  return '/pages/quiz/index?bankId=' + summary.bankId
}

function getNavMetrics() {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 20

  let menuButton = null
  if (wx.getMenuButtonBoundingClientRect) {
    menuButton = wx.getMenuButtonBoundingClientRect()
  }

  if (!menuButton || !menuButton.width) {
    return {
      statusBarHeight: statusBarHeight,
      navHeight: statusBarHeight + 88,
      navTop: statusBarHeight + 24
    }
  }

  return {
    statusBarHeight: statusBarHeight,
    navHeight: statusBarHeight + menuButton.height + (menuButton.top - statusBarHeight) * 2,
    navTop: menuButton.top
  }
}

Page({
  data: {
    themeMode: 'day',
    summary: null,
    statusBarHeight: 20,
    navHeight: 108,
    navTop: 44
  },

  onLoad() {
    const settings = storage.getSettings() || {}
    this.setData(Object.assign({}, getNavMetrics(), {
      themeMode: settings.themeMode === 'night' ? 'night' : 'day'
    }))
  },

  onShow() {
    this.setData({
      themeMode: (storage.getSettings() || {}).themeMode === 'night' ? 'night' : 'day',
      summary: storage.get('LATEST_QUIZ_SUMMARY', null)
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
      return
    }

    wx.switchTab({
      url: '/pages/bank/index'
    })
  },

  reviewWrongQuestions() {
    wx.navigateTo({
      url: '/pages/quiz/index?mode=review'
    })
  },

  restartQuiz() {
    const summary = this.data.summary

    if (!summary) {
      return
    }

    wx.redirectTo({
      url: getRestartUrl(summary)
    })
  },

  backToBank() {
    wx.switchTab({
      url: '/pages/bank/index'
    })
  }
})
