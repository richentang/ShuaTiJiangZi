const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')
const aiCompletionNotifier = require('../../utils/aiCompletionNotifier')
const aiCompletionPoller = require('../../utils/aiCompletionPoller')

const CATEGORY_PRESETS = {
  hot: {
    label: '热门',
    keywords: ['热门', '推荐', '高频', '精选']
  },
  software: {
    label: '软件工程',
    keywords: ['软件工程', 'software']
  },
  cs: {
    label: '计算机科学',
    keywords: ['计算机科学', '计算机', 'cs']
  },
  ai: {
    label: '人工智能',
    keywords: ['人工智能', 'ai']
  },
  ee: {
    label: '电子信息',
    keywords: ['电子信息', '通信', '硬件', '嵌入式', 'ee']
  }
}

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

function matchesCategoryKeyword(bank, category) {
  const preset = CATEGORY_PRESETS[category]

  if (!preset || !preset.keywords || !preset.keywords.length) {
    return false
  }

  const name = normalizeText(bank && bank.name)
  const description = normalizeText(bank && bank.description)

  return preset.keywords.some(function (keyword) {
    const text = normalizeText(keyword)
    return !!text && (name.includes(text) || description.includes(text))
  })
}

function inferCategory(bank) {
  const directCategory = normalizeText(bank && bank.category)

  if (directCategory) {
    return directCategory
  }

  return Object.keys(CATEGORY_PRESETS).find(function (key) {
    return key !== 'hot' && matchesCategoryKeyword(bank, key)
  }) || ''
}

function isHotBank(bank) {
  const category = inferCategory(bank)

  if (category === 'hot') {
    return true
  }

  if (!category && bank && bank.sourceType === 'system') {
    return true
  }

  return matchesCategoryKeyword(bank, 'hot')
}

function buildBanksWithQuestionCount(banks, questions) {
  return (banks || []).map(function (bank) {
    const repairedBank = storage.repairStoredData(bank)
    const questionCount = typeof bank.questionCount === 'number'
      ? bank.questionCount
      : questions.filter(function (question) {
        return question.bankId === bank.id
      }).length
    const category = repairedBank.category || inferCategory(repairedBank)

    return Object.assign({}, repairedBank, {
      questionCount: questionCount,
      category: category,
      categoryName: repairedBank.categoryName || (CATEGORY_PRESETS[category] ? CATEGORY_PRESETS[category].label : ''),
      aiCompletionStatus: repairedBank.aiCompletionStatus || '',
      aiCompletionText: repairedBank.aiCompletionStatus === 'processing'
        ? 'AI 正在补全答案与解析'
        : (repairedBank.aiCompletionStatus === 'failed' ? 'AI 补全未完成' : ''),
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
    themeMode: 'day',
    allBanks: [],
    visibleBanks: [],
    searchKeyword: '',
    activeTab: 'hot',
    topTabs: [
      { key: 'hot', label: '热门', category: 'hot' },
      { key: 'mine', label: '我的题库' },
      { key: 'software', label: '软件工程', category: 'software' },
      { key: 'cs', label: '计算机科学', category: 'cs' },
      { key: 'ai', label: '人工智能', category: 'ai' },
      { key: 'ee', label: '电子信息', category: 'ee' }
    ],
    hotCategories: [
      { name: '软件工程', theme: 'paper', category: 'software' },
      { name: '计算机科学', theme: 'gold', category: 'cs' },
      { name: '人工智能', theme: 'paper', category: 'ai' },
      { name: '电子信息', theme: 'gold', category: 'ee' }
    ]
  },

  onShow() {
    const settings = storage.getSettings() || {}
    const themeMode = settings.themeMode === 'night' ? 'night' : 'day'

    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({
        active: 1,
        themeMode: themeMode
      })
    }

    storage.initStorage()
    this.setData({
      themeMode: themeMode
    })
    this.loadBanks().finally(function () {
      this.startAiCompletionPoller()
    }.bind(this))
  },

  onHide() {
    this.stopAiCompletionPoller()
  },

  onUnload() {
    this.stopAiCompletionPoller()
  },

  onPullDownRefresh() {
    this.loadBanks().finally(function () {
      wx.stopPullDownRefresh()
    })
  },

  loadBanks() {
    const page = this

    if (storage.isLoggedIn()) {
      const processingSnapshot = aiCompletionNotifier.snapshotProcessingBankIds()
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
        aiCompletionNotifier.notifyReadyBanks(processingSnapshot)
        page.startAiCompletionPoller()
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

  refreshLocalBankList() {
    const questions = storage.getQuestions()
    const banks = buildBanksWithQuestionCount(storage.getBanks(), questions)

    this.setData({
      allBanks: banks
    })
    this.applyFilters()
  },

  startAiCompletionPoller() {
    if (!this.aiCompletionPoller) {
      this.aiCompletionPoller = aiCompletionPoller.createPoller(function () {
        this.refreshLocalBankList()
      }.bind(this))
    }

    this.aiCompletionPoller.start()
  },

  stopAiCompletionPoller() {
    if (this.aiCompletionPoller) {
      this.aiCompletionPoller.stop()
    }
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
        return bank.sourceType === 'system' && isHotBank(bank)
      })
    }

    const tab = this.data.topTabs.find(function (item) {
      return item.key === activeTab
    })
    const category = tab && tab.category ? tab.category : ''

    return allBanks.filter(function (bank) {
      return bank.sourceType === 'system' && inferCategory(bank) === category
    })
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

  showAllHot() {
    this.setData({
      activeTab: 'hot',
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
    const category = event.currentTarget.dataset.category || ''

    this.setData({
      activeTab: category || 'hot',
      searchKeyword: ''
    })
    this.applyFilters()
  },

  getBankByEvent(event) {
    const bankId = event.currentTarget.dataset.id
    return (this.data.allBanks || []).find(function (bank) {
      return bank.id === bankId
    }) || null
  },

  guardBankReady(bank) {
    if (!bank) {
      return true
    }

    if (bank.aiCompletionStatus === 'processing') {
      wx.showToast({
        title: 'AI 正在补全答案和解析，请稍后再刷题',
        icon: 'none'
      })
      return false
    }

    if (bank.aiCompletionStatus === 'failed') {
      wx.showToast({
        title: 'AI 补全未完成，暂时不能刷题',
        icon: 'none'
      })
      return false
    }

    return true
  },

  startQuiz(event) {
    const bankId = event.currentTarget.dataset.id
    const questionCount = Number(event.currentTarget.dataset.count || 0)
    const bank = this.getBankByEvent(event)

    if (!questionCount) {
      wx.showToast({
        title: '该题库暂时无题目',
        icon: 'none'
      })
      return
    }

    if (!this.guardBankReady(bank)) {
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?bankId=' + bankId
    })
  },

  startRecite(event) {
    const bankId = event.currentTarget.dataset.id
    const questionCount = Number(event.currentTarget.dataset.count || 0)
    const bank = this.getBankByEvent(event)

    if (!questionCount) {
      wx.showToast({
        title: '该题库暂时无题目',
        icon: 'none'
      })
      return
    }

    if (!this.guardBankReady(bank)) {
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
      title: '删除题库',
      content: '题库和题目会一起删除，是否继续？',
      confirmColor: '#8B1E22',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        if (storage.isLoggedIn()) {
          bankCloudService.deleteBank(bankId).finally(function () {
            page.loadBanks()
            wx.showToast({
              title: '已删除',
              icon: 'success'
            })
          })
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
  }
})
