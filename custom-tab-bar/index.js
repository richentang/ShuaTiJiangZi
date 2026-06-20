Component({
  data: {
    active: 0,
    list: [
      { pagePath: '/pages/home/index', text: '首页', icon: 'home-o' },
      { pagePath: '/pages/bank/index', text: '题库', icon: 'apps-o' },
      { pagePath: '/pages/profile/index', text: '我的', icon: 'user-o' }
    ]
  },

  methods: {
    onChange(event) {
      const index = event.detail
      const item = this.data.list[index]
      wx.switchTab({
        url: item.pagePath
      })
    }
  }
})
