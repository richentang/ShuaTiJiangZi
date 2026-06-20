const storage = require('../../utils/storage')

function formatDate(timestamp) {
  if (!timestamp) {
    return ''
  }

  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return month + '-' + day
}

function filterBanks(banks, keyword) {
  const text = String(keyword || '').trim().toLowerCase()

  if (!text) {
    return banks
  }

  return banks.filter(function (bank) {
    const name = String(bank.name || '').toLowerCase()
    const description = String(bank.description || '').toLowerCase()
    return name.includes(text) || description.includes(text)
  })
}

Page({
  data: {
    banks: [],
    filteredBanks: [],
    searchKeyword: '',
    activeTab: 'hot',
    topTabs: [
      { key: 'hot', label: '热门' },
      { key: 'software', label: '软件工程' },
      { key: 'cs', label: '计算机科学与技术' },
      { key: 'ai', label: '人工智能' },
      { key: 'ee', label: '电子信息工程' }
    ],
    hotCategories: [
      { name: '软件工程', theme: 'orange', iconClass: 'category-code' },
      { name: '计算机科学与技术', theme: 'peach', iconClass: 'category-chip' },
      { name: '人工智能', theme: 'blue', iconClass: 'category-ai' },
      { name: '电子信息工程', theme: 'green', iconClass: 'category-circuit' }
    ]
  },

  onShow() {
    storage.initStorage()
    this.loadBanks()
  },

  onPullDownRefresh() {
    this.loadBanks()
    wx.stopPullDownRefresh()
  },

  loadBanks() {
    const questions = storage.getQuestions()
    const banks = storage.getBanks().map(function (bank) {
      const questionCount = questions.filter(function (question) {
        return question.bankId === bank.id
      }).length

      return Object.assign({}, bank, {
        questionCount: questionCount,
        updatedText: formatDate(bank.updatedAt || bank.createdAt)
      })
    })

    this.setData({
      banks: banks,
      filteredBanks: filterBanks(banks, this.data.searchKeyword)
    })
  },

  onSearchInput(event) {
    const keyword = event.detail.value

    this.setData({
      searchKeyword: keyword,
      filteredBanks: filterBanks(this.data.banks, keyword)
    })
  },

  clearSearch() {
    this.setData({
      searchKeyword: '',
      filteredBanks: this.data.banks
    })
  },

  switchTab(event) {
    const key = event.currentTarget.dataset.key

    this.setData({
      activeTab: key
    })

    if (key === 'hot') {
      this.clearSearch()
      return
    }

    const target = this.data.topTabs.find(function (tab) {
      return tab.key === key
    })

    const keyword = target ? target.label : ''

    this.setData({
      searchKeyword: keyword,
      filteredBanks: filterBanks(this.data.banks, keyword)
    })
  },

  tapCategory(event) {
    const name = event.currentTarget.dataset.name

    this.setData({
      activeTab: 'hot',
      searchKeyword: name,
      filteredBanks: filterBanks(this.data.banks, name)
    })
  },

  deleteBank(event) {
    const bankId = event.currentTarget.dataset.id
    const page = this

    wx.showModal({
      title: '删除题库',
      content: '题库和题目会一起删除，是否继续？',
      confirmColor: '#EF4444',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        storage.removeBank(bankId)
        page.loadBanks()
        wx.showToast({
          title: '已删除',
          icon: 'success'
        })
      }
    })
  },

  goUpload(event) {
    const bankId = event.currentTarget.dataset.id
    storage.saveSettings({
      uploadBankId: bankId
    })
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  startQuiz(event) {
    const bankId = event.currentTarget.dataset.id
    const questionCount = Number(event.currentTarget.dataset.count || 0)

    if (!questionCount) {
      wx.showToast({
        title: '请先添加题目',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?bankId=' + bankId
    })
  },

  startRecite(event) {
    const bankId = event.currentTarget.dataset.id
    const questionCount = Number(event.currentTarget.dataset.count || 0)

    if (!questionCount) {
      wx.showToast({
        title: '请先添加题目',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/recite/index?bankId=' + bankId
    })
  }
})
