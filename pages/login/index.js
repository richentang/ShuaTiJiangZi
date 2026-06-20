const storage = require('../../utils/storage')

function wxPromise(api, options) {
  return new Promise(function (resolve, reject) {
    api(Object.assign({}, options, {
      success: resolve,
      fail: reject
    }))
  })
}

Page({
  data: {
    agreed: true,
    loading: false
  },

  onLoad() {
    storage.initStorage()

    if (storage.isLoggedIn()) {
      wx.switchTab({
        url: '/pages/profile/index'
      })
    }
  },

  toggleAgreement() {
    this.setData({
      agreed: !this.data.agreed
    })
  },

  showAgreement() {
    wx.showModal({
      title: '用户协议与隐私政策',
      content: '当前页面已接入微信账号快捷登录。若后续准备正式上线，建议补充你自己的用户协议和隐私政策详情页。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  async handleWechatLogin() {
    if (this.data.loading) {
      return
    }

    if (!this.data.agreed) {
      wx.showToast({
        title: '请先同意协议',
        icon: 'none'
      })
      return
    }

    this.setData({
      loading: true
    })

    try {
      const loginRes = await wxPromise(wx.login)
      const profileRes = await wxPromise(wx.getUserProfile, {
        desc: '用于完善学习账号信息'
      })

      storage.saveUserProfile(Object.assign({}, profileRes.userInfo, {
        loginAt: Date.now()
      }))
      storage.saveLoginSession({
        code: loginRes.code,
        loginAt: Date.now()
      })

      wx.showToast({
        title: '登录成功',
        icon: 'success'
      })

      setTimeout(function () {
        wx.switchTab({
          url: '/pages/profile/index'
        })
      }, 300)
    } catch (error) {
      wx.showToast({
        title: '微信登录未完成',
        icon: 'none'
      })
    } finally {
      this.setData({
        loading: false
      })
    }
  }
})
