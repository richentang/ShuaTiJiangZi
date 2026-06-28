const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')
const personalDataService = require('../../services/personalDataService')
const questionUtil = require('../../utils/question')

function formatDate(timestamp) {
  if (!timestamp) {
    return ''
  }

  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return month + '-' + day + ' ' + hour + ':' + minute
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
    favoriteItems: [],
    statusBarHeight: 20,
    navHeight: 108,
    navTop: 44,
    stats: {
      total: 0,
      single: 0,
      fill: 0,
      essay: 0
    }
  },

  onLoad() {
    this.setData(getNavMetrics())
  },

  onShow() {
    storage.initStorage()
    const settings = storage.getSettings() || {}
    this.setData({
      themeMode: settings.themeMode === 'night' ? 'night' : 'day'
    })
    if (storage.isLoggedIn()) {
      this.loadRemoteFavoriteQuestions().finally(function () {
        this.loadFavorites()
      }.bind(this))
      return
    }

    this.loadFavorites()
  },

  onPullDownRefresh() {
    if (storage.isLoggedIn()) {
      this.loadRemoteFavoriteQuestions().finally(function () {
        this.loadFavorites()
        wx.stopPullDownRefresh()
      }.bind(this))
      return
    }

    this.loadFavorites()
    wx.stopPullDownRefresh()
  },

  loadRemoteFavoriteQuestions() {
    const favoriteIds = storage.getFavoriteQuestions()
    if (!favoriteIds.length) {
      return Promise.resolve(null)
    }

    return bankCloudService.getQuestionByIds(favoriteIds)
  },

  loadFavorites() {
    const favoriteIds = storage.getFavoriteQuestions()
    const banks = storage.getBanks()
    const items = favoriteIds.map(function (questionId) {
      const question = storage.repairStoredData(storage.getQuestionById(questionId))
      if (!question) {
        return null
      }

      const bank = storage.repairStoredData(banks.find(function (item) {
        return item.id === question.bankId
      }))
      const decoratedQuestion = questionUtil.decorateQuestion(question)

      return {
        id: question.id,
        bankId: question.bankId,
        bankName: bank ? bank.name : '未知题库',
        typeText: decoratedQuestion.typeText,
        title: decoratedQuestion.title || question.title,
        answer: questionUtil.formatAnswerWithOptions(question) || '暂无答案',
        analysis: question.analysis,
        analysisSource: question.analysisSource || '',
        updatedText: formatDate(question.updatedAt || question.createdAt)
      }
    }).filter(Boolean)

    this.setData({
      favoriteItems: items,
      stats: {
        total: items.length,
        single: items.filter(function (item) { return item.typeText === '单选题' || item.typeText === '选择题' }).length,
        fill: items.filter(function (item) { return item.typeText === '填空题' }).length,
        essay: items.filter(function (item) { return item.typeText === '简答题' }).length
      }
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
      return
    }

    wx.switchTab({
      url: '/pages/profile/index'
    })
  },

  startPractice() {
    if (!this.data.favoriteItems.length) {
      wx.showToast({
        title: '暂无收藏题目',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?mode=favorite'
    })
  },

  removeFavorite(event) {
    const questionId = event.currentTarget.dataset.id
    storage.toggleFavorite(questionId)
    this.loadFavorites()

    wx.showToast({
      title: '已取消收藏',
      icon: 'success'
    })
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  }
})
