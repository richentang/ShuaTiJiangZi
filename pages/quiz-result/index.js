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

Page({
  data: {
    summary: null
  },

  onShow() {
    this.setData({
      summary: storage.get('LATEST_QUIZ_SUMMARY', null)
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
