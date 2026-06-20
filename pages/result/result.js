const bankService = require('../../services/bankService')

Page({
  data: {
    result: null
  },

  onShow() {
    this.setData({
      result: bankService.getLatestHistory()
    })
  },

  backHome() {
    wx.reLaunch({
      url: '/pages/index/index'
    })
  },

  practiceWrong() {
    wx.navigateTo({
      url: '/pages/exam/exam?mode=wrong'
    })
  }
})
