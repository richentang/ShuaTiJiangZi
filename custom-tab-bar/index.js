Component({
  data: {
    active: 0,
    themeMode: 'day',
    list: [
      { pagePath: '/pages/home/index', text: '首页', icon: 'home-o' },
      { pagePath: '/pages/bank/index', text: '题库', icon: 'description-o' },
      { pagePath: '/pages/profile/index', text: '我的', icon: 'user-o' }
    ]
  },

  pageLifetimes: {
    show() {
      let themeMode = 'day'
      try {
        const settings = wx.getStorageSync('APP_SETTINGS') || {}
        themeMode = settings.themeMode === 'night' ? 'night' : 'day'
      } catch (error) {}

      const pages = getCurrentPages()
      const currentPage = pages[pages.length - 1]
      const currentRoute = currentPage ? '/' + currentPage.route : ''
      const active = this.data.list.findIndex(function (item) {
        return item.pagePath === currentRoute
      })

      if (active >= 0 && (active !== this.data.active || themeMode !== this.data.themeMode)) {
        this.setData({
          active: active,
          themeMode: themeMode
        })
        return
      }

      if (themeMode !== this.data.themeMode) {
        this.setData({
          themeMode: themeMode
        })
      }
    }
  },

  methods: {
    onChange(event) {
      const index = Number(event.currentTarget.dataset.index)
      const item = this.data.list[index]
      if (!item) {
        return
      }

      wx.switchTab({
        url: item.pagePath
      })
    }
  }
})
