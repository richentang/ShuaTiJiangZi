const authService = require('../../services/authService')
const personalDataService = require('../../services/personalDataService')
const storage = require('../../utils/storage')

Page({
  data: {
    agreed: true,
    loading: false,
    nickName: '',
    avatarUrl: ''
  },

  onLoad() {
    storage.initStorage()

    if (storage.isLoggedIn()) {
      wx.switchTab({
        url: '/pages/profile/index'
      })
      return
    }

    const userInfo = storage.getUserProfile()
    if (userInfo) {
      this.setData({
        nickName: userInfo.nickName || '',
        avatarUrl: userInfo.avatarUrl || ''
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
      content: '登录后我们会基于微信身份创建你的学习账户，并保存昵称、头像和最近登录时间，用于后续同步题库、错题和学习记录。',
      showCancel: false,
      confirmText: '我知道了'
    })
  },

  onNickNameInput(event) {
    this.setData({
      nickName: event.detail.value || ''
    })
  },

  onChooseAvatar(event) {
    this.setData({
      avatarUrl: event.detail && event.detail.avatarUrl ? event.detail.avatarUrl : ''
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

    const profile = {
      nickName: (this.data.nickName || '').trim(),
      avatarUrl: this.data.avatarUrl || ''
    }

    if (!profile.nickName) {
      wx.showToast({
        title: '请先填写昵称',
        icon: 'none'
      })
      return
    }

    if (!profile.avatarUrl) {
      wx.showToast({
        title: '请先选择头像',
        icon: 'none'
      })
      return
    }

    this.setData({
      loading: true
    })

    try {
      await authService.login(profile)
      await personalDataService.syncAll()

      wx.showToast({
        title: '登录成功',
        icon: 'success'
      })

      setTimeout(function () {
        wx.switchTab({
          url: '/pages/profile/index'
        })
      }, 250)
    } catch (error) {
      console.error('登录失败', error)
      wx.showToast({
        title: '登录失败，请重试',
        icon: 'none'
      })
    } finally {
      this.setData({
        loading: false
      })
    }
  }
})
