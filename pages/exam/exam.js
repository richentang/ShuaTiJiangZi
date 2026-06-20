const judgeUtil = require('../../utils/judge')
const bankService = require('../../services/bankService')

Page({
  data: {
    bankId: '',
    bankName: '',
    mode: 'bank',
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    userAnswer: '',
    selectedOption: '',
    optionKeys: ['A', 'B', 'C', 'D'],
    judgeResult: null,
    answers: [],
    submitted: false,
    progressText: ''
  },

  onLoad(options) {
    const mode = options.mode || 'bank'

    if (mode === 'wrong') {
      this.loadWrongQuestions()
      return
    }

    this.loadBankQuestions(options.bankId)
  },

  loadBankQuestions(bankId) {
    const bank = bankService.getBankById(bankId)

    if (!bank) {
      wx.showToast({
        title: '题库不存在',
        icon: 'none'
      })
      return
    }

    this.initExam({
      bankId: bank.id,
      bankName: bank.name,
      mode: 'bank',
      questions: bank.questions || []
    })
  },

  loadWrongQuestions() {
    const wrongBook = bankService.getWrongBook()
    const questions = wrongBook.map(function (item) {
      const question = Object.assign({}, item.question)
      question._bankId = item.bankId
      question._bankName = item.bankName
      return question
    })

    this.initExam({
      bankId: 'wrong',
      bankName: '错题本练习',
      mode: 'wrong',
      questions: questions
    })
  },

  initExam(payload) {
    const questions = payload.questions || []
    this.setData({
      bankId: payload.bankId,
      bankName: payload.bankName,
      mode: payload.mode,
      questions: questions,
      currentIndex: 0,
      currentQuestion: questions[0] || null,
      userAnswer: '',
      selectedOption: '',
      judgeResult: null,
      answers: [],
      submitted: false,
      progressText: questions.length ? '1 / ' + questions.length : '0 / 0'
    })
  },

  selectOption(event) {
    if (this.data.submitted) {
      return
    }

    this.setData({
      selectedOption: event.currentTarget.dataset.value,
      userAnswer: event.currentTarget.dataset.value
    })
  },

  onInputAnswer(event) {
    this.setData({
      userAnswer: event.detail.value
    })
  },

  submitOrNext() {
    if (!this.data.currentQuestion) {
      wx.navigateBack()
      return
    }

    if (this.data.submitted) {
      this.goNext()
      return
    }

    if (!String(this.data.userAnswer || '').trim()) {
      wx.showToast({
        title: '请先作答',
        icon: 'none'
      })
      return
    }

    this.submitAnswer()
  },

  submitAnswer() {
    const question = this.data.currentQuestion
    const judgeResult = judgeUtil.judge(question, this.data.userAnswer)
    const sourceBankId = question._bankId || this.data.bankId
    const sourceBankName = question._bankName || this.data.bankName
    const answerRecord = {
      bankId: sourceBankId,
      bankName: sourceBankName,
      question: question,
      userAnswer: this.data.userAnswer,
      judgeResult: judgeResult
    }
    const answers = this.data.answers.concat(answerRecord)

    if (judgeResult.correct) {
      bankService.removeWrongQuestion(sourceBankId, question.id)
    } else {
      bankService.addWrongQuestion(answerRecord)
    }

    this.setData({
      judgeResult: judgeResult,
      answers: answers,
      submitted: true
    })
  },

  goNext() {
    const nextIndex = this.data.currentIndex + 1

    if (nextIndex >= this.data.questions.length) {
      this.finishExam()
      return
    }

    this.setData({
      currentIndex: nextIndex,
      currentQuestion: this.data.questions[nextIndex],
      userAnswer: '',
      selectedOption: '',
      judgeResult: null,
      submitted: false,
      progressText: (nextIndex + 1) + ' / ' + this.data.questions.length
    })
  },

  finishExam() {
    const answers = this.data.answers
    const total = answers.length
    const correctCount = answers.filter(function (item) {
      return item.judgeResult.correct
    }).length
    const wrongCount = total - correctCount
    const result = {
      id: 'history-' + Date.now(),
      bankId: this.data.bankId,
      bankName: this.data.bankName,
      mode: this.data.mode,
      total: total,
      correctCount: correctCount,
      wrongCount: wrongCount,
      accuracy: total ? Math.round((correctCount / total) * 100) : 0,
      answers: answers,
      createdAt: Date.now()
    }

    bankService.saveHistory(result)
    wx.redirectTo({
      url: '/pages/result/result'
    })
  }
})
