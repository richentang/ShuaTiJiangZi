const storage = require('../../utils/storage')
const personalDataService = require('../../services/personalDataService')
const bankCloudService = require('../../services/bankCloudService')

function startOfDay(date) {
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  return target.getTime()
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 6) {
    return '夜深了，轻量复习一会儿吧'
  }
  if (hour < 12) {
    return '早上好，开始今天的练习'
  }
  if (hour < 18) {
    return '下午好，继续保持节奏'
  }
  return '晚上好，巩固今天的收获'
}

function getWeekDays() {
  const today = new Date()
  const day = today.getDay() || 7
  const monday = new Date(today)
  monday.setDate(today.getDate() - day + 1)
  monday.setHours(0, 0, 0, 0)

  const labels = ['一', '二', '三', '四', '五', '六', '日']
  return labels.map(function (label, index) {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return {
      label: label,
      time: startOfDay(date),
      checked: false,
      today: startOfDay(date) === startOfDay(today)
    }
  })
}

function sumTodayMinutes(records) {
  const today = startOfDay(new Date())
  const duration = records.filter(function (record) {
    return startOfDay(record.answeredAt || 0) === today
  }).reduce(function (total, record) {
    return total + (Number(record.duration) || 0)
  }, 0)

  return Math.ceil(duration / 60)
}

function getFavoriteCount() {
  return storage.getFavoriteQuestions().length
}

function getBankCount(bank, questions) {
  return bank.questionCount || questions.filter(function (question) {
    return question.bankId === bank.id
  }).length
}

Page({
  data: {
    greeting: '',
    stats: {
      bankCount: 0,
      practiceableCount: 0,
      reviewCount: 0,
      favoriteCount: 0,
      todayMinutes: 0
    },
    weekDays: [],
    recentBank: null,
    hasBank: false,
    notice: '最近更新了云端题库与学习数据同步能力',
    banners: [
      {
        id: 'banner-ai',
        title: 'AI 导入，持续进化',
        desc: '后续可以继续接入 PDF、Word、Excel 智能导入',
        image: ''
      },
      {
        id: 'banner-pdf',
        title: '支持文本快速导入',
        desc: '复制题目文本，快速生成题库草稿',
        image: ''
      },
      {
        id: 'banner-review',
        title: '错题自动沉淀',
        desc: '收藏、错题、学习记录都已支持云端同步',
        image: ''
      }
    ],
    activeRecentTab: 'recent',
    recentList: [],
    importList: []
  },

  onShow() {
    storage.initStorage()
    if (storage.isLoggedIn()) {
      Promise.allSettled([
        personalDataService.syncAll(),
        bankCloudService.getBanks()
      ]).finally(function () {
        this.loadHomeData()
      }.bind(this))
      return
    }

    this.loadHomeData()
  },

  onPullDownRefresh() {
    if (storage.isLoggedIn()) {
      Promise.allSettled([
        personalDataService.syncAll(),
        bankCloudService.getBanks()
      ]).finally(function () {
        this.loadHomeData()
        wx.stopPullDownRefresh()
      }.bind(this))
      return
    }

    this.loadHomeData()
    wx.stopPullDownRefresh()
  },

  loadHomeData() {
    const banks = storage.getBanks()
    const questions = storage.getQuestions()
    const records = storage.getStudyRecords()
    const wrongQuestions = storage.getWrongQuestions()
    const weekDays = getWeekDays()
    const userBanks = banks.filter(function (bank) {
      return bank.sourceType !== 'system'
    })
    const importList = userBanks.map(function (bank) {
      return {
        id: bank.id,
        name: bank.name,
        sourceType: bank.sourceType || 'user',
        count: getBankCount(bank, questions)
      }
    })
    const recentList = storage.getRecentPracticeBankIds().map(function (bankId) {
      const bank = banks.find(function (item) {
        return item.id === bankId
      })
      if (!bank) {
        return null
      }

      return {
        id: bank.id,
        name: bank.name,
        sourceType: bank.sourceType || 'user',
        count: getBankCount(bank, questions)
      }
    }).filter(Boolean)

    records.forEach(function (record) {
      const recordDay = startOfDay(record.answeredAt || 0)
      const target = weekDays.find(function (item) {
        return item.time === recordDay
      })
      if (target) {
        target.checked = true
      }
    })

    const recentBank = recentList.length
      ? recentList[0]
      : (importList.length ? importList[0] : null)

    this.setData({
      greeting: getGreeting(),
      stats: {
        bankCount: userBanks.length,
        practiceableCount: questions.length,
        reviewCount: wrongQuestions.length,
        favoriteCount: getFavoriteCount(),
        todayMinutes: sumTodayMinutes(records)
      },
      weekDays: weekDays,
      recentBank: recentBank,
      hasBank: !!recentBank,
      recentList: recentList,
      importList: importList
    })
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  goBank() {
    wx.switchTab({
      url: '/pages/bank/index'
    })
  },

  goReview() {
    wx.navigateTo({
      url: '/pages/review/index'
    })
  },

  goProfile() {
    wx.switchTab({
      url: '/pages/profile/index'
    })
  },

  switchRecentTab(event) {
    this.setData({
      activeRecentTab: event.currentTarget.dataset.tab
    })
  },

  goFavorites() {
    wx.navigateTo({
      url: '/pages/favorites/index'
    })
  },

  removeRecentBank(event) {
    const bankId = event.currentTarget.dataset.id
    const nextIds = storage.getRecentPracticeBankIds().filter(function (id) {
      return id !== bankId
    })

    storage.saveRecentPracticeBankIds(nextIds)
    this.loadHomeData()
    wx.showToast({
      title: '\u5df2\u79fb\u51fa',
      icon: 'success'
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

        if (storage.isLoggedIn()) {
          bankCloudService.deleteBank(bankId).finally(function () {
            page.loadHomeData()
            wx.showToast({
              title: '已删除',
              icon: 'success'
            })
          })
          return
        }

        storage.removeBank(bankId)
        page.loadHomeData()
        wx.showToast({
          title: '已删除',
          icon: 'success'
        })
      }
    })
  },

  startPractice(event) {
    const bankId = event && event.currentTarget && event.currentTarget.dataset.id

    if (!this.data.hasBank) {
      this.goUpload()
      return
    }

    wx.navigateTo({
      url: '/pages/quiz/index?bankId=' + (bankId || this.data.recentBank.id)
    })
  }
})
