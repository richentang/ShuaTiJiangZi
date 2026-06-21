const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')
const questionUtil = require('../../utils/question')

function ensureQuestionStored(question) {
  if (!question || !question.id) {
    return
  }

  storage.upsertQuestion(question)
}

Page({
  data: {
    bankId: '',
    bank: null,
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    progress: 0,
    showAnswer: false,
    favorite: false
  },

  onLoad(options) {
    storage.initStorage()
    const reciteOptions = options || {}

    if (storage.isLoggedIn() && reciteOptions.bankId) {
      bankCloudService.getQuestionsByBank(reciteOptions.bankId).finally(function () {
        this.initRecite(reciteOptions)
      }.bind(this))
      return
    }

    this.initRecite(reciteOptions)
  },

  initRecite(options) {
    const bank = storage.getBankById(options.bankId)
    const questions = storage.getQuestionsByBankId(options.bankId).map(questionUtil.decorateQuestion)

    this.setData({
      bankId: options.bankId || '',
      bank: bank,
      questions: questions,
      currentIndex: 0,
      currentQuestion: questions[0] || null,
      progress: questions.length ? Math.round(100 / questions.length) : 0,
      showAnswer: false,
      favorite: questions[0] ? storage.isFavorite(questions[0].id) : false
    })
  },

  toggleAnswer() {
    this.setData({
      showAnswer: !this.data.showAnswer
    })
  },

  toggleFavorite() {
    if (!this.data.currentQuestion) {
      return
    }

    ensureQuestionStored(this.data.currentQuestion)
    const favorite = storage.toggleFavorite(this.data.currentQuestion.id)
    this.setData({
      favorite: favorite
    })

    wx.showToast({
      title: favorite ? '已收藏' : '已取消',
      icon: 'none'
    })
  },

  prevQuestion() {
    if (this.data.currentIndex <= 0) {
      wx.showToast({
        title: '已经是第一题',
        icon: 'none'
      })
      return
    }

    this.switchQuestion(this.data.currentIndex - 1)
  },

  nextQuestion() {
    if (this.data.currentIndex + 1 >= this.data.questions.length) {
      wx.showToast({
        title: '已经背完啦',
        icon: 'success'
      })
      return
    }

    this.switchQuestion(this.data.currentIndex + 1)
  },

  switchQuestion(index) {
    const question = this.data.questions[index]

    this.setData({
      currentIndex: index,
      currentQuestion: question,
      progress: Math.round(((index + 1) / this.data.questions.length) * 100),
      showAnswer: false,
      favorite: storage.isFavorite(question.id)
    })
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  }
})
