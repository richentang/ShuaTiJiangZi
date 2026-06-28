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
    wrongItems: [],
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
      this.syncWrongQuestions().finally(function () {
        this.loadWrongQuestions()
      }.bind(this))
      return
    }

    this.loadWrongQuestions()
  },

  onPullDownRefresh() {
    if (storage.isLoggedIn()) {
      this.syncWrongQuestions().finally(function () {
        this.loadWrongQuestions()
        wx.stopPullDownRefresh()
      }.bind(this))
      return
    }

    this.loadWrongQuestions()
    wx.stopPullDownRefresh()
  },

  syncWrongQuestions() {
    return personalDataService.getWrongQuestions().then(function () {
      const questionIds = storage.getWrongQuestions().map(function (item) {
        return item.questionId
      }).filter(Boolean)

      if (!questionIds.length) {
        return null
      }

      return bankCloudService.getQuestionByIds(questionIds)
    })
  },

  loadWrongQuestions() {
    const wrongQuestions = storage.getWrongQuestions()
    const banks = storage.getBanks()
    const items = wrongQuestions.map(function (wrongItem) {
      const question = storage.repairStoredData(storage.getQuestionById(wrongItem.questionId))
      if (!question) {
        return null
      }

      const bank = storage.repairStoredData(banks.find(function (item) {
        return item.id === question.bankId
      }))
      const decoratedQuestion = questionUtil.decorateQuestion(question)

      return {
        id: wrongItem.questionId,
        bankId: question.bankId,
        bankName: bank ? bank.name : '未知题库',
        typeText: decoratedQuestion.typeText,
        title: question.title,
        userAnswer: wrongItem.userAnswer || '未作答',
        answer: questionUtil.formatAnswerWithOptions(question, wrongItem.answer || question.answer) || '暂无答案',
        analysis: question.analysis,
        analysisSource: question.analysisSource || '',
        updatedText: formatDate(wrongItem.updatedAt)
      }
    }).filter(Boolean)

    this.setData({
      wrongItems: items,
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

  startReview() {
    if (!this.data.wrongItems.length) {
      wx.showToast({
        title: '暂无待复习题',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?mode=wrong'
    })
  },

  removeWrong(event) {
    const questionId = event.currentTarget.dataset.id
    storage.removeWrongQuestion(questionId)
    this.loadWrongQuestions()

    wx.showToast({
      title: '已移除',
      icon: 'success'
    })
  },

  goUpload() {
    wx.switchTab({
      url: '/pages/upload/index'
    })
  }
})
