const bankService = require('../../services/bankService')

Page({
  data: {
    wrongBook: []
  },

  onShow() {
    this.loadWrongBook()
  },

  loadWrongBook() {
    this.setData({
      wrongBook: bankService.getWrongBook()
    })
  },

  practiceWrong() {
    if (!this.data.wrongBook.length) {
      wx.showToast({
        title: '暂无错题',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/exam/exam?mode=wrong'
    })
  },

  clearWrongBook() {
    const page = this
    wx.showModal({
      title: '清空错题本',
      content: '确定清空所有错题吗？',
      success: function (res) {
        if (res.confirm) {
          bankService.saveWrongBook([])
          page.loadWrongBook()
        }
      }
    })
  }
})
