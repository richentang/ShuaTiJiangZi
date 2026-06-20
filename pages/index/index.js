const bankService = require('../../services/bankService')
const importService = require('../../services/importService')

Page({
  data: {
    banks: [],
    wrongCount: 0,
    importing: false
  },

  onShow() {
    this.loadData()
  },

  loadData() {
    this.setData({
      banks: bankService.getBanks(),
      wrongCount: bankService.getWrongBook().length
    })
  },

  importBanks() {
    const page = this

    if (this.data.importing) {
      return
    }

    this.setData({
      importing: true
    })

    importService.importBankFromFile().then(function (result) {
      wx.showToast({
        title: '导入' + result.bank.questions.length + '题',
        icon: 'success'
      })
      page.setData({
        banks: result.banks,
        importing: false
      })
    }).catch(function (error) {
      if (error && error.cancelled) {
        page.setData({
          importing: false
        })
        return
      }

      wx.showModal({
        title: '导入失败',
        content: error.message || '无法识别该文件',
        showCancel: false
      })
      page.setData({
        importing: false
      })
    })
  },

  resetDefaultBanks() {
    const banks = bankService.importDefaultBanks()
    wx.showToast({
      title: '已恢复示例',
      icon: 'success'
    })
    this.setData({
      banks: banks
    })
  },

  startExam(event) {
    const bankId = event.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/exam/exam?bankId=' + bankId
    })
  },

  goWrongBook() {
    wx.navigateTo({
      url: '/pages/wrong/wrong'
    })
  }
})
