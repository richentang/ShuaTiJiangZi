const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')

function formatDate(timestamp) {
  if (!timestamp) {
    return ''
  }

  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return month + '-' + day
}

function normalizeText(value) {
  return String(value || '').trim().toLowerCase()
}

function buildBanksWithQuestionCount(banks, questions) {
  return (banks || []).map(function (bank) {
    const questionCount = typeof bank.questionCount === 'number'
      ? bank.questionCount
      : questions.filter(function (question) {
        return question.bankId === bank.id
      }).length

    return Object.assign({}, bank, {
      questionCount: questionCount,
      updatedText: formatDate(bank.updatedAt || bank.createdAt)
    })
  })
}

function filterBanksByKeyword(banks, keyword) {
  const text = normalizeText(keyword)

  if (!text) {
    return banks
  }

  return (banks || []).filter(function (bank) {
    const name = normalizeText(bank.name)
    const description = normalizeText(bank.description)
    return name.includes(text) || description.includes(text)
  })
}

Page({
  data: {
    allBanks: [],
    visibleBanks: [],
    searchKeyword: '',
    activeTab: 'hot',
    topTabs: [
      { key: 'hot', label: '热门' },
      { key: 'mine', label: '我的题库' },
      { key: 'software', label: '软件工程', keyword: '软件工程' },
      { key: 'cs', label: '计算机科学与技术', keyword: '计算机科学与技术' },
      { key: 'ai', label: '人工智能', keyword: '人工智能' },
      { key: 'ee', label: '电子信息工程', keyword: '电子信息工程' }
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
    this.loadBanks().finally(function () {
      wx.stopPullDownRefresh()
    })
  },

  loadBanks() {
    const page = this

    if (storage.isLoggedIn()) {
      return Promise.allSettled([
        bankCloudService.getBanks(),
        bankCloudService.getSystemBanks()
      ]).finally(function () {
        const questions = storage.getQuestions()
        const banks = buildBanksWithQuestionCount(storage.getBanks(), questions)
        page.setData({
          allBanks: banks
        })
        page.applyFilters()
      })
    }

    return bankCloudService.getSystemBanks().catch(function () {
      return null
    }).finally(function () {
      const questions = storage.getQuestions()
      const banks = buildBanksWithQuestionCount(storage.getBanks(), questions)

      page.setData({
        allBanks: banks
      })
      page.applyFilters()
    })
  },

  getBanksForActiveTab() {
    const activeTab = this.data.activeTab
    const allBanks = this.data.allBanks || []

    if (activeTab === 'mine') {
      return allBanks.filter(function (bank) {
        return bank.sourceType !== 'system'
      })
    }

    if (activeTab === 'hot') {
      return allBanks.filter(function (bank) {
        return bank.sourceType === 'system'
      })
    }

    const tab = this.data.topTabs.find(function (item) {
      return item.key === activeTab
    })
    const keyword = tab && tab.keyword ? tab.keyword : ''

    return filterBanksByKeyword(allBanks.filter(function (bank) {
      return bank.sourceType === 'system'
    }), keyword)
  },

  applyFilters() {
    const baseBanks = this.getBanksForActiveTab()
    const visibleBanks = filterBanksByKeyword(baseBanks, this.data.searchKeyword)

    this.setData({
      visibleBanks: visibleBanks
    })
  },

  onSearchInput(event) {
    this.setData({
      searchKeyword: event.detail.value || ''
    })
    this.applyFilters()
  },

  clearSearch() {
    this.setData({
      searchKeyword: ''
    })
    this.applyFilters()
  },

  switchTab(event) {
    const key = event.currentTarget.dataset.key

    this.setData({
      activeTab: key,
      searchKeyword: ''
    })
    this.applyFilters()
  },

  tapCategory(event) {
    const name = event.currentTarget.dataset.name

    this.setData({
      activeTab: 'hot',
      searchKeyword: name
    })
    this.applyFilters()
  },

  startQuiz(event) {
    const bankId = event.currentTarget.dataset.id
    const questionCount = Number(event.currentTarget.dataset.count || 0)

    if (!questionCount) {
      wx.showToast({
        title: '该题库暂无题目',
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
        title: '该题库暂无题目',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/recite/index?bankId=' + bankId
    })
  },

  deleteBank(event) {
    const bankId = event.currentTarget.dataset.id
    const page = this

    wx.showModal({
      title: '\u5220\u9664\u9898\u5e93',
      content: '\u9898\u5e93\u548c\u9898\u76ee\u4f1a\u4e00\u8d77\u5220\u9664\uff0c\u662f\u5426\u7ee7\u7eed\uff1f',
      confirmColor: '#EF4444',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        if (storage.isLoggedIn()) {
          bankCloudService.deleteBank(bankId).finally(function () {
            page.loadBanks()
            wx.showToast({
              title: '\u5df2\u5220\u9664',
              icon: 'success'
            })
          })
          return
        }

        storage.removeBank(bankId)
        page.loadBanks()
        wx.showToast({
          title: '\u5df2\u5220\u9664',
          icon: 'success'
        })
      }
    })
  }
})
