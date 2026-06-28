const storage = require('../../utils/storage')

const THEME_OPTIONS = [
  {
    value: 'day',
    label: '白天模式',
    color: '#8B1E22'
  },
  {
    value: 'night',
    label: '夜间模式',
    color: '#C14A4D'
  }
]

const FONT_SIZE_OPTIONS = [
  {
    value: 'large',
    label: '字体大'
  },
  {
    value: 'small',
    label: '字体小'
  }
]

function getNavMetrics() {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 20

  let menuButton = null
  if (wx.getMenuButtonBoundingClientRect) {
    menuButton = wx.getMenuButtonBoundingClientRect()
  }

  if (!menuButton || !menuButton.width) {
    return {
      navHeight: statusBarHeight + 88,
      navTop: statusBarHeight + 24
    }
  }

  return {
    navHeight: statusBarHeight + menuButton.height + (menuButton.top - statusBarHeight) * 2,
    navTop: menuButton.top
  }
}

function formatCacheSize() {
  try {
    const info = wx.getStorageInfoSync()
    const kb = Number(info.currentSize || 0)
    if (kb >= 1024) {
      return (kb / 1024).toFixed(1) + ' MB'
    }
    return kb + ' KB'
  } catch (error) {
    return '0 KB'
  }
}

Page({
  data: {
    navHeight: 108,
    navTop: 44,
    themeMode: 'day',
    themeColor: '#8B1E22',
    themeLabel: '白天模式',
    themeIndex: 0,
    themeOptions: THEME_OPTIONS,
    fontSizeLabel: '字体大',
    fontSizeIndex: 0,
    fontSizeOptions: FONT_SIZE_OPTIONS,
    cacheSizeText: '0 KB',
    settings: {}
  },

  onLoad() {
    this.setData(getNavMetrics())
  },

  onShow() {
    storage.initStorage()
    this.loadSettings()
  },

  loadSettings() {
    const settings = storage.getSettings() || {}
    const themeMode = settings.themeMode === 'night' ? 'night' : 'day'
    const theme = THEME_OPTIONS.find(function (item) {
      return item.value === themeMode
    }) || THEME_OPTIONS[0]
    const fontSizeValue = settings.quizFontSize === 'small' ? 'small' : 'large'
    const fontSize = FONT_SIZE_OPTIONS.find(function (item) {
      return item.value === fontSizeValue
    }) || FONT_SIZE_OPTIONS[0]

    this.setData({
      settings: settings,
      themeMode: theme.value,
      themeColor: theme.color,
      themeLabel: theme.label,
      themeIndex: THEME_OPTIONS.findIndex(function (item) {
        return item.value === theme.value
      }),
      fontSizeLabel: fontSize.label,
      fontSizeIndex: FONT_SIZE_OPTIONS.findIndex(function (item) {
        return item.value === fontSize.value
      }),
      cacheSizeText: formatCacheSize()
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.switchTab({
      url: '/pages/profile/index'
    })
  },

  onThemeChange(event) {
    const index = Number(event.detail.value || 0)
    const option = THEME_OPTIONS[index] || THEME_OPTIONS[0]

    storage.saveSettings({
      themeMode: option.value
    })

    this.setData({
      themeMode: option.value,
      themeColor: option.color,
      themeLabel: option.label,
      themeIndex: index
    })

    wx.showToast({
      title: option.label + '已启用',
      icon: 'none'
    })
  },

  onFontSizeChange(event) {
    const index = Number(event.detail.value || 0)
    const option = FONT_SIZE_OPTIONS[index] || FONT_SIZE_OPTIONS[0]

    storage.saveSettings({
      quizFontSize: option.value
    })

    this.setData({
      fontSizeLabel: option.label,
      fontSizeIndex: index
    })

    wx.showToast({
      title: option.label + '已设置',
      icon: 'none'
    })
  },

  clearLocalCache() {
    const page = this

    wx.showModal({
      title: '清理本地缓存',
      content: '将清除草稿、最近使用等缓存数据并重新统计空间，不会删除题库和题目。',
      confirmText: '立即清理',
      confirmColor: '#9E2A2B',
      success(res) {
        if (!res.confirm) {
          return
        }

        try {
          storage.clearImportDraft()
          storage.saveRecentPracticeBankIds([])
          page.loadSettings()
          wx.showToast({
            title: '缓存已清理',
            icon: 'success'
          })
        } catch (error) {
          wx.showToast({
            title: '清理失败',
            icon: 'none'
          })
        }
      }
    })
  },

  toggleNotice() {
    wx.showToast({
      title: '通知提醒敬请期待',
      icon: 'none'
    })
  },

  showAbout() {
    wx.showModal({
      title: '关于刷题匠',
      content: '刷题匠 2.4.0\n助你高效复习与练题。',
      showCancel: false,
      confirmColor: '#9E2A2B'
    })
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确认退出当前账号吗？本地学习数据会继续保留。',
      confirmText: '退出',
      confirmColor: '#9E2A2B',
      success(res) {
        if (!res.confirm) {
          return
        }

        storage.clearLoginState()
        wx.showToast({
          title: '已退出登录',
          icon: 'success'
        })
        setTimeout(function () {
          wx.reLaunch({
            url: '/pages/login/index'
          })
        }, 300)
      }
    })
  }
})
