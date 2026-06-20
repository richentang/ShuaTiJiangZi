const storage = require('../../utils/storage')

function startOfDay(date) {
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  return target.getTime()
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 6) {
    return '夜深了，轻量复习一下'
  }
  if (hour < 12) {
    return '早上好，开始今日练习'
  }
  if (hour < 18) {
    return '下午好，继续保持节奏'
  }
  return '晚上好，巩固今天所学'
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

Page({
  data: {
    greeting: '',
    stats: {
      bankCount: 0,
      practiceableCount: 0,
      reviewCount: 0,
      todayMinutes: 0
    },
    weekDays: [],
    recentBank: null,
    hasBank: false,
    notice: '6月18日更新“湖北恩施学院2026-病原生物学”题库',
    banners: [
      {
        id: 'banner-ai',
        title: 'AI导入 · 重磅未来',
        desc: '预留轮播图位，后续可替换为运营图片',
        image: ''
      },
      {
        id: 'banner-pdf',
        title: '支持文本导入',
        desc: '复制题目文本，快速生成本地题库',
        image: ''
      },
      {
        id: 'banner-review',
        title: '复习更有节奏',
        desc: '错题自动沉淀，随时回炉练习',
        image: ''
      }
    ],
    activeRecentTab: 'recent',
    recentList: []
  },

  onShow() {
    storage.initStorage()
    this.loadHomeData()
  },

  onPullDownRefresh() {
    this.loadHomeData()
    wx.stopPullDownRefresh()
  },

  loadHomeData() {
    const banks = storage.getBanks()
    const questions = storage.getQuestions()
    const records = storage.getStudyRecords()
    const wrongQuestions = storage.getWrongQuestions()
    const weekDays = getWeekDays()
    const recentList = banks.map(function (bank) {
      return {
        id: bank.id,
        name: bank.name,
        count: bank.questionCount || questions.filter(function (question) {
          return question.bankId === bank.id
        }).length
      }
    })

    records.forEach(function (record) {
      const recordDay = startOfDay(record.answeredAt || 0)
      const target = weekDays.find(function (item) {
        return item.time === recordDay
      })
      if (target) {
        target.checked = true
      }
    })

    const recentBank = banks.length ? banks[0] : null

    this.setData({
      greeting: getGreeting(),
      stats: {
        bankCount: banks.length,
        practiceableCount: questions.length,
        reviewCount: wrongQuestions.length,
        todayMinutes: sumTodayMinutes(records)
      },
      weekDays: weekDays,
      recentBank: recentBank,
      hasBank: !!recentBank,
      recentList: recentList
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

  goRecite() {
    if (!this.data.hasBank) {
      wx.showToast({
        title: '请先创建题库',
        icon: 'none'
      })
      return
    }

    wx.navigateTo({
      url: '/pages/recite/index?bankId=' + this.data.recentBank.id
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
