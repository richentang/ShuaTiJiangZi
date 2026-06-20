const storage = require('../../utils/storage')
const questionUtil = require('../../utils/question')

function getQuestionIdsFromWrongBook() {
  return storage.getWrongQuestions().map(function (item) {
    return item.questionId
  })
}

function getInitialAnswerState(question) {
  if (!question) {
    return {
      userAnswer: '',
      selectedOption: '',
      selectedOptions: []
    }
  }

  if (question.type === questionUtil.QUESTION_TYPES.MULTIPLE) {
    return {
      userAnswer: '',
      selectedOption: '',
      selectedOptions: []
    }
  }

  return {
    userAnswer: '',
    selectedOption: '',
    selectedOptions: []
  }
}

function getAnswerPayload(question, data) {
  if (!question) {
    return ''
  }

  if (question.type === questionUtil.QUESTION_TYPES.MULTIPLE) {
    return data.selectedOptions.slice()
  }

  if (question.type === questionUtil.QUESTION_TYPES.SINGLE || question.type === questionUtil.QUESTION_TYPES.JUDGE) {
    return data.selectedOption || data.userAnswer
  }

  return data.userAnswer
}

function hasAnswered(question, data) {
  const payload = getAnswerPayload(question, data)

  if (Array.isArray(payload)) {
    return payload.length > 0
  }

  return !!String(payload || '').trim()
}

function withOptionState(question, pageData) {
  if (!question || !Array.isArray(question.optionList) || !question.optionList.length) {
    return question
  }

  const selectedOption = pageData.selectedOption
  const selectedOptions = pageData.selectedOptions || []
  const result = pageData.result || {}
  const correctAnswerList = result.correctAnswerList || []
  const submitted = !!pageData.submitted

  const optionList = question.optionList.map(function (option) {
    const selected = question.type === questionUtil.QUESTION_TYPES.MULTIPLE
      ? selectedOptions.indexOf(option.key) > -1
      : selectedOption === option.key
    const correct = submitted && correctAnswerList.indexOf(option.key) > -1
    const wrong = submitted && selected && result.canJudge && !result.isCorrect && !correct

    return Object.assign({}, option, {
      selected: selected,
      correct: correct,
      wrong: wrong
    })
  })

  return Object.assign({}, question, {
    optionList: optionList
  })
}

Page({
  data: {
    mode: 'bank',
    bankId: '',
    bank: null,
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    progress: 0,
    userAnswer: '',
    selectedOption: '',
    selectedOptions: [],
    submitted: false,
    result: null,
    favorite: false,
    startedAt: 0,
    correctCount: 0,
    wrongCount: 0
  },

  onLoad(options) {
    storage.initStorage()
    this.initQuiz(options || {})
  },

  initQuiz(options) {
    const mode = options.mode || 'bank'
    let questions = []
    let bank = null

    if (mode === 'wrong') {
      const ids = getQuestionIdsFromWrongBook()
      questions = storage.getQuestions().filter(function (question) {
        return ids.indexOf(question.id) > -1
      })
      bank = {
        id: 'wrong',
        name: '错题复习'
      }
    } else {
      bank = storage.getBankById(options.bankId)
      questions = storage.getQuestionsByBankId(options.bankId)
    }

    const decoratedQuestions = questions.map(questionUtil.decorateQuestion)
    const initialQuestion = decoratedQuestions[0] || null
    const initialState = getInitialAnswerState(initialQuestion)
    const initialViewQuestion = withOptionState(initialQuestion, Object.assign({}, initialState, {
      submitted: false,
      result: null
    }))

    this.setData({
      mode: mode,
      bankId: bank ? bank.id : '',
      bank: bank,
      questions: decoratedQuestions,
      currentIndex: 0,
      currentQuestion: initialViewQuestion,
      progress: decoratedQuestions.length ? Math.round(100 / decoratedQuestions.length) : 0,
      userAnswer: initialState.userAnswer,
      selectedOption: initialState.selectedOption,
      selectedOptions: initialState.selectedOptions,
      submitted: false,
      result: null,
      favorite: initialQuestion ? storage.isFavorite(initialQuestion.id) : false,
      startedAt: Date.now(),
      correctCount: 0,
      wrongCount: 0
    })
  },

  selectOption(event) {
    if (this.data.submitted) {
      return
    }

    const question = this.data.currentQuestion
    const value = event.currentTarget.dataset.value

    if (!question) {
      return
    }

    if (question.type === questionUtil.QUESTION_TYPES.MULTIPLE) {
      const selectedOptions = this.data.selectedOptions.slice()
      const index = selectedOptions.indexOf(value)

      if (index > -1) {
        selectedOptions.splice(index, 1)
      } else {
        selectedOptions.push(value)
      }

      selectedOptions.sort()

      const nextData = {
        selectedOptions: selectedOptions,
        userAnswer: selectedOptions.join('、')
      }

      this.setData(Object.assign({}, nextData, {
        currentQuestion: withOptionState(question, Object.assign({}, this.data, nextData))
      }))
      return
    }

    const nextData = {
      selectedOption: value,
      userAnswer: value
    }

    this.setData(Object.assign({}, nextData, {
      currentQuestion: withOptionState(question, Object.assign({}, this.data, nextData))
    }))
  },

  onAnswerInput(event) {
    this.setData({
      userAnswer: event.detail.value
    })
  },

  toggleFavorite() {
    if (!this.data.currentQuestion) {
      return
    }

    const favorite = storage.toggleFavorite(this.data.currentQuestion.id)
    this.setData({
      favorite: favorite
    })

    wx.showToast({
      title: favorite ? '已收藏' : '已取消',
      icon: 'none'
    })
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  submitAnswer() {
    const question = this.data.currentQuestion

    if (!question) {
      return
    }

    if (!hasAnswered(question, this.data) && question.type !== questionUtil.QUESTION_TYPES.ESSAY) {
      wx.showToast({
        title: '请先作答',
        icon: 'none'
      })
      return
    }

    const answerPayload = getAnswerPayload(question, this.data)
    const result = questionUtil.judgeAnswer(question, answerPayload)
    const duration = Math.max(1, Math.round((Date.now() - this.data.startedAt) / 1000))
    const isCorrect = result.canJudge ? result.isCorrect : false
    const storedUserAnswer = questionUtil.formatUserAnswerForStorage(answerPayload)

    storage.addStudyRecord({
      questionId: question.id,
      bankId: question.bankId,
      userAnswer: storedUserAnswer,
      isCorrect: isCorrect,
      duration: duration,
      answeredAt: Date.now()
    })

    if (result.canJudge && result.isCorrect) {
      storage.removeWrongQuestion(question.id)
    }

    if (result.canJudge && !result.isCorrect) {
      storage.addWrongQuestion({
        questionId: question.id,
        bankId: question.bankId,
        userAnswer: storedUserAnswer,
        answer: result.correctAnswer
      })
    }

    this.setData({
      submitted: true,
      result: result,
      currentQuestion: withOptionState(question, Object.assign({}, this.data, {
        submitted: true,
        result: result
      })),
      correctCount: this.data.correctCount + (isCorrect ? 1 : 0),
      wrongCount: this.data.wrongCount + (result.canJudge && !result.isCorrect ? 1 : 0)
    })
  },

  nextQuestion() {
    const nextIndex = this.data.currentIndex + 1

    if (nextIndex >= this.data.questions.length) {
      this.finishQuiz()
      return
    }

    const nextQuestion = this.data.questions[nextIndex]
    const nextState = getInitialAnswerState(nextQuestion)
    const nextViewQuestion = withOptionState(nextQuestion, Object.assign({}, nextState, {
      submitted: false,
      result: null
    }))

    this.setData({
      currentIndex: nextIndex,
      currentQuestion: nextViewQuestion,
      progress: Math.round(((nextIndex + 1) / this.data.questions.length) * 100),
      userAnswer: nextState.userAnswer,
      selectedOption: nextState.selectedOption,
      selectedOptions: nextState.selectedOptions,
      submitted: false,
      result: null,
      favorite: storage.isFavorite(nextQuestion.id),
      startedAt: Date.now()
    })
  },

  finishQuiz() {
    const total = this.data.questions.length
    const correctCount = this.data.correctCount

    wx.showModal({
      title: '练习完成',
      content: '共 ' + total + ' 题，答对 ' + correctCount + ' 题，客观题错题已自动加入复习。',
      confirmText: '返回题库',
      cancelText: '再练一次',
      success: function (res) {
        if (res.confirm) {
          wx.switchTab({
            url: '/pages/bank/index'
          })
        } else {
          const url = this.data.mode === 'wrong'
            ? '/pages/quiz/index?mode=wrong'
            : '/pages/quiz/index?bankId=' + this.data.currentQuestion.bankId
          wx.redirectTo({
            url: url
          })
        }
      }.bind(this)
    })
  }
})
