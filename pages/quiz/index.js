const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')
const questionUtil = require('../../utils/question')

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function getQuestionIdsFromWrongBook() {
  return storage.getWrongQuestions().map(function (item) {
    return item.questionId
  })
}

function getFavoriteQuestionIds() {
  return storage.getFavoriteQuestions()
}

function extractOptionLetters(value) {
  const text = trim(Array.isArray(value) ? value.join('') : value).toUpperCase()
  const letters = text.match(/[A-H]/g) || []
  const unique = []

  letters.forEach(function (letter) {
    if (unique.indexOf(letter) === -1) {
      unique.push(letter)
    }
  })

  return unique
}

function normalizeJudgeAnswer(value) {
  const text = trim(value).toLowerCase()

  if (['correct', 'true', 't', 'yes', 'y', '1'].indexOf(text) > -1) {
    return '正确'
  }

  if (['wrong', 'false', 'f', 'no', 'n', '0'].indexOf(text) > -1) {
    return '错误'
  }

  return ''
}

function getQuestionType(question) {
  return question && question.type
}

function hasReferenceAnswer(question) {
  if (!question) {
    return false
  }

  if (Array.isArray(question.answer)) {
    return question.answer.map(trim).filter(Boolean).length > 0
  }

  return !!trim(question.answer || question.answerText)
}

function getInitialAnswerState() {
  return {
    userAnswer: '',
    selectedOption: '',
    selectedOptions: [],
    submitted: false,
    result: null,
    generatingAnalysis: false,
    startedAt: 0
  }
}

function createOptionItem(key, text) {
  return {
    key: key,
    text: trim(text)
  }
}

function isJudgeLikeOption(option) {
  if (!option) {
    return false
  }

  return !!(
    normalizeJudgeAnswer(option.key) ||
    normalizeJudgeAnswer(option.text)
  )
}

function extractInlineChoiceAnswer(text) {
  const source = trim(text)
  let answer = ''
  let title = source
  const bracketMatch = source.match(/[()]\s*([A-H]{1,8})\s*[)]/i)

  if (bracketMatch) {
    answer = bracketMatch[1].toUpperCase()
    title = trim(title.replace(bracketMatch[0], ''))
  }

  const answerMatch = title.match(/(?:answer|ans)\s*[: ]?\s*([A-H]{1,8})\s*$/i)
  if (answerMatch) {
    answer = answer || answerMatch[1].toUpperCase()
    title = trim(title.replace(answerMatch[0], ''))
  }

  return {
    title: title,
    answer: answer
  }
}

function splitChoiceQuestionFromTitle(title) {
  const compact = trim(title).replace(/\s+/g, ' ')
  const optionStart = compact.search(/A(?:[.\)])/)

  if (optionStart <= 0) {
    return null
  }

  const rawHeader = trim(compact.slice(0, optionStart))
  const rest = trim(compact.slice(optionStart))
  const starts = []
  const reg = /([A-H])(?:[.\)])/g
  let match

  while ((match = reg.exec(rest))) {
    starts.push({
      key: match[1],
      index: match.index
    })
  }

  if (starts.length < 2) {
    return null
  }

  const header = extractInlineChoiceAnswer(rawHeader)
  const options = starts.map(function (item, index) {
    const end = index + 1 < starts.length ? starts[index + 1].index : rest.length
    const segment = trim(rest.slice(item.index, end))
    const text = trim(segment.replace(/^([A-H])(?:[.\)]\s*)/, ''))

    return createOptionItem(item.key, text)
  }).filter(function (item) {
    return item.text
  })

  if (options.length < 2) {
    return null
  }

  return {
    title: header.title,
    answer: header.answer,
    options: options
  }
}

function normalizeQuestionForQuiz(rawQuestion) {
  const decorated = questionUtil.decorateQuestion(storage.repairStoredData(rawQuestion))
  let title = trim(decorated.title)
  let answer = decorated.answer
  let answerText = trim(decorated.answerText)
  let type = decorated.type
  let optionList = Array.isArray(decorated.optionList) ? decorated.optionList.slice() : []

  if (!optionList.length) {
    const parsedChoice = splitChoiceQuestionFromTitle(title)

    if (parsedChoice) {
      title = parsedChoice.title
      optionList = parsedChoice.options

      if (!trim(answerText) && parsedChoice.answer) {
        answerText = parsedChoice.answer
      }

      if ((!answer || (Array.isArray(answer) && !answer.length)) && parsedChoice.answer) {
        answer = parsedChoice.answer
      }
    }
  }

  if (optionList.length && optionList.length === 2 && optionList.every(isJudgeLikeOption)) {
    type = questionUtil.QUESTION_TYPES.JUDGE
    answer = normalizeJudgeAnswer(answerText || answer)
    answerText = answer
  } else if (optionList.length) {
    const letters = extractOptionLetters(answerText || answer)
    type = letters.length > 1 ? questionUtil.QUESTION_TYPES.MULTIPLE : questionUtil.QUESTION_TYPES.SINGLE
    answer = type === questionUtil.QUESTION_TYPES.MULTIPLE ? letters : (letters[0] || trim(answer))
    answerText = type === questionUtil.QUESTION_TYPES.MULTIPLE ? letters.join(',') : trim(answer)
  } else if (normalizeJudgeAnswer(answerText || answer)) {
    type = questionUtil.QUESTION_TYPES.JUDGE
    answer = normalizeJudgeAnswer(answerText || answer)
    answerText = answer
    optionList = [
      createOptionItem('正确', '正确'),
      createOptionItem('错误', '错误')
    ]
  } else if (Number(decorated.blankCount || 0) > 0) {
    type = questionUtil.QUESTION_TYPES.FILL
  }

  return Object.assign({}, decorated, {
    title: title,
    type: type,
    answer: answer,
    answerText: answerText || questionUtil.formatAnswerForDisplay(Object.assign({}, decorated, {
      type: type,
      answer: answer
    })),
    optionList: optionList,
    typeText: questionUtil.getTypeText(type, '')
  })
}

function getAnswerPayload(question, data) {
  if (!question) {
    return ''
  }

  if (getQuestionType(question) === questionUtil.QUESTION_TYPES.MULTIPLE) {
    return data.selectedOptions.slice()
  }

  if (
    getQuestionType(question) === questionUtil.QUESTION_TYPES.SINGLE ||
    getQuestionType(question) === questionUtil.QUESTION_TYPES.JUDGE
  ) {
    return data.selectedOption || data.userAnswer
  }

  return data.userAnswer
}

function hasAnswered(question, data) {
  const payload = getAnswerPayload(question, data)

  if (Array.isArray(payload)) {
    return payload.length > 0
  }

  return !!trim(payload)
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Number(seconds) || 0)
  const minutes = Math.floor(safeSeconds / 60)
  const remainSeconds = safeSeconds % 60

  return String(minutes).padStart(2, '0') + ':' + String(remainSeconds).padStart(2, '0')
}

function buildReviewResult(question, userAnswer, isAnswered) {
  const judgedResult = questionUtil.judgeAnswer(question, userAnswer)
  const isCorrect = isAnswered && judgedResult.canJudge && judgedResult.isCorrect
  const questionAnalysis = trim(question && question.analysis)

  return Object.assign({}, judgedResult, {
    analysis: questionAnalysis,
    analysisSource: questionAnalysis ? (question.analysisSource === 'ai' ? 'ai' : 'manual') : '',
    isCorrect: isCorrect,
    feedbackTitle: isAnswered ? (isCorrect ? '正确' : '错误') : '未作答'
  })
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
    const selected = getQuestionType(question) === questionUtil.QUESTION_TYPES.MULTIPLE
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

function ensureQuestionStored(question) {
  if (!question || !question.id) {
    return
  }

  if (!storage.getQuestionById(question.id)) {
    storage.upsertQuestion(question)
    return
  }

  storage.upsertQuestion(question)
}

function getNavMetrics() {
  const systemInfo = wx.getSystemInfoSync()
  const statusBarHeight = systemInfo.statusBarHeight || 20

  let menuButton = null
  if (wx.getMenuButtonBoundingClientRect) {
    menuButton = wx.getMenuButtonBoundingClientRect()
  }

  if (!menuButton || !menuButton.width) {
    return {
      statusBarHeight: statusBarHeight,
      navHeight: statusBarHeight + 88,
      navTop: statusBarHeight + 24,
      navSideWidth: 120
    }
  }

  return {
    statusBarHeight: statusBarHeight,
    navHeight: statusBarHeight + menuButton.height + (menuButton.top - statusBarHeight) * 2,
    navTop: menuButton.top,
    navSideWidth: Math.max(120, Math.round(systemInfo.windowWidth - menuButton.left) * 2)
  }
}

function guardBankReadyForQuiz(bankId) {
  const bank = storage.getBankById(bankId)

  if (!bank) {
    return true
  }

  if (bank.aiCompletionStatus === 'processing') {
    wx.showToast({
      title: 'AI正在补全答案和解析，请稍后再刷题',
      icon: 'none'
    })
    return false
  }

  if (bank.aiCompletionStatus === 'failed') {
    wx.showToast({
      title: 'AI补全未完成，暂不能刷题',
      icon: 'none'
    })
    return false
  }

  return true
}

function cloneQuestionState(state) {
  return Object.assign({}, state, {
    selectedOptions: Array.isArray(state && state.selectedOptions) ? state.selectedOptions.slice() : [],
    result: state && state.result ? Object.assign({}, state.result) : null
  })
}

Page({
  data: {
    themeMode: 'day',
    quizFontSize: 'large',
    isLoading: true,
    mode: 'bank',
    isReviewMode: false,
    bankId: '',
    bank: null,
    questions: [],
    currentIndex: 0,
    currentQuestion: null,
    progress: 0,
    progressText: '',
    userAnswer: '',
    selectedOption: '',
    selectedOptions: [],
    submitted: false,
    result: null,
    generatingAnalysis: false,
    favorite: false,
    startedAt: 0,
    correctCount: 0,
    wrongCount: 0,
    showQuestionSheet: false,
    questionSheetItems: [],
    statusBarHeight: 20,
    navHeight: 108,
    navTop: 44,
    navSideWidth: 120,
    doodleEnabled: false,
    doodleTool: 'pen',
    doodleColor: '#d64d50',
    doodleWidth: 6,
    doodleCanvasWidth: 375,
    doodleCanvasHeight: 667,
    doodleFabLeft: 0,
    doodleFabTop: 0,
    doodleColors: ['#d64d50', '#111827', '#f4b400', '#2e7d32', '#2563eb'],
    doodleWidths: [4, 8, 14]
  },

  onLoad(options) {
    storage.initStorage()
    this.questionStateMap = {}
    this.doodleStrokes = []
    this.currentDoodleStroke = null
    this.doodleFabDrag = null
    this.quizStartedAt = Date.now()
    const systemInfo = wx.getSystemInfoSync()
    const windowWidth = systemInfo.windowWidth || 375
    const windowHeight = systemInfo.windowHeight || 667
    this.setData(Object.assign({}, getNavMetrics(), {
      doodleCanvasWidth: windowWidth,
      doodleCanvasHeight: windowHeight,
      doodleFabLeft: Math.max(12, windowWidth - 32),
      doodleFabTop: Math.max(120, Math.round(windowHeight * 0.48))
    }))
    this.applyDisplaySettings()
    const quizOptions = options || {}

    if (storage.isLoggedIn() && quizOptions.bankId) {
      bankCloudService.getQuestionsByBank(quizOptions.bankId).finally(function () {
        if (!guardBankReadyForQuiz(quizOptions.bankId)) {
          setTimeout(function () {
            wx.navigateBack({ delta: 1 })
          }, 800)
          return
        }
        this.initQuiz(quizOptions)
      }.bind(this))
      return
    }

    if (storage.isLoggedIn() && (quizOptions.mode === 'wrong' || quizOptions.mode === 'favorite')) {
      const ids = quizOptions.mode === 'wrong' ? getQuestionIdsFromWrongBook() : getFavoriteQuestionIds()
      bankCloudService.getQuestionByIds(ids).finally(function () {
        this.initQuiz(quizOptions)
      }.bind(this))
      return
    }

    if (quizOptions.bankId && !guardBankReadyForQuiz(quizOptions.bankId)) {
      setTimeout(function () {
        wx.navigateBack({ delta: 1 })
      }, 800)
      return
    }

    this.initQuiz(quizOptions)
  },

  onShow() {
    this.applyDisplaySettings()
  },

  applyDisplaySettings() {
    const settings = storage.getSettings() || {}
    this.setData({
      themeMode: settings.themeMode === 'night' ? 'night' : 'day',
      quizFontSize: settings.quizFontSize === 'small' ? 'small' : 'large'
    })
  },

  initQuiz(options) {
    const mode = options.mode || 'bank'
    let questions = []
    let bank = null
    const latestSummary = storage.get('LATEST_QUIZ_SUMMARY', null)

    if (mode === 'review') {
      const reviewItems = latestSummary && Array.isArray(latestSummary.reviewItems)
        ? latestSummary.reviewItems
        : []
      const questionIds = reviewItems.map(function (item) {
        return item.questionId
      })
      questions = storage.getQuestions().filter(function (question) {
        return questionIds.indexOf(question.id) > -1
      }).sort(function (left, right) {
        return questionIds.indexOf(left.id) - questionIds.indexOf(right.id)
      })
      bank = {
        id: latestSummary && latestSummary.bankId ? latestSummary.bankId : 'review',
          name: latestSummary && latestSummary.bankName ? latestSummary.bankName : '错题复习'
      }
    } else if (mode === 'wrong') {
      const ids = getQuestionIdsFromWrongBook()
      questions = storage.getQuestions().filter(function (question) {
        return ids.indexOf(question.id) > -1
      })
      bank = {
        id: 'wrong',
        name: '错题复习'
      }
    } else if (mode === 'favorite') {
      const ids = getFavoriteQuestionIds()
      questions = storage.getQuestions().filter(function (question) {
        return ids.indexOf(question.id) > -1
      })
      bank = {
        id: 'favorite',
        name: '收藏复习'
      }
    } else {
      bank = storage.getBankById(options.bankId)
      questions = storage.getQuestionsByBankId(options.bankId)
    }

    const quizQuestions = questions.map(normalizeQuestionForQuiz)
    this.questionStateMap = {}
    this.quizStartedAt = Date.now()

    quizQuestions.forEach(function (question) {
      this.questionStateMap[question.id] = getInitialAnswerState()
    }, this)

    if (mode === 'review' && latestSummary && Array.isArray(latestSummary.reviewItems)) {
      latestSummary.reviewItems.forEach(function (item) {
        const question = quizQuestions.find(function (quizQuestion) {
          return quizQuestion.id === item.questionId
        })

        if (!question) {
          return
        }

        const userAnswer = item.userAnswer || ''
        const state = getInitialAnswerState()
        state.userAnswer = userAnswer
        state.selectedOption = (
          question.type === questionUtil.QUESTION_TYPES.SINGLE ||
          question.type === questionUtil.QUESTION_TYPES.JUDGE
        ) ? trim(userAnswer) : ''
        state.selectedOptions = question.type === questionUtil.QUESTION_TYPES.MULTIPLE
          ? extractOptionLetters(userAnswer)
          : []
        state.submitted = true
        state.startedAt = item.answeredAt || latestSummary.createdAt || Date.now()
        state.result = buildReviewResult(question, userAnswer, !!item.isAnswered)
        this.questionStateMap[question.id] = state
      }, this)
    }

    this.setData({
      isLoading: false,
      mode: mode,
      isReviewMode: mode === 'review',
      bankId: bank ? bank.id : '',
      bank: bank,
      questions: quizQuestions,
      currentIndex: 0,
      currentQuestion: null,
      progress: 0,
      progressText: '',
      userAnswer: '',
      selectedOption: '',
      selectedOptions: [],
      submitted: false,
      result: null,
      favorite: false,
      startedAt: Date.now(),
      correctCount: 0,
      wrongCount: 0,
      showQuestionSheet: false,
      questionSheetItems: []
    }, function () {
      if (quizQuestions.length) {
        this.switchQuestion(0)
      }
    }.bind(this))
  },

  getQuestionState(question) {
    if (!question) {
      return getInitialAnswerState()
    }

    if (!this.questionStateMap[question.id]) {
      this.questionStateMap[question.id] = getInitialAnswerState()
    }

    return this.questionStateMap[question.id]
  },

  saveQuestionState(question, patch) {
    const current = this.getQuestionState(question)
    this.questionStateMap[question.id] = Object.assign({}, current, patch)
    return this.questionStateMap[question.id]
  },

  buildQuestionSheetItems(activeIndex) {
    return this.data.questions.map(function (question, index) {
      const state = this.getQuestionState(question)
      const answered = hasAnswered(question, state)
      const submitted = !!state.submitted
      const result = state.result || null
      let status = 'default'

      if (index === activeIndex) {
        status = 'current'
      } else if (submitted && result && result.canJudge) {
        status = result.isCorrect ? 'correct' : 'wrong'
      } else if (answered) {
        status = 'answered'
      }

      return {
        id: question.id,
        index: index,
        number: index + 1,
        favorite: storage.isFavorite(question.id),
        status: status
      }
    }, this)
  },

  syncStats() {
    const states = Object.keys(this.questionStateMap).map(function (key) {
      return this.questionStateMap[key]
    }, this)

    const correctCount = states.filter(function (item) {
      return item.submitted && item.result && item.result.canJudge && item.result.isCorrect
    }).length

    const wrongCount = states.filter(function (item) {
      return item.submitted && item.result && item.result.canJudge && !item.result.isCorrect
    }).length

    this.setData({
      correctCount: correctCount,
      wrongCount: wrongCount
    })
  },

  removeQuestionFromWrongMode(questionId) {
    if (this.data.mode !== 'wrong') {
      return
    }

    const currentQuestions = this.data.questions || []
    const removeIndex = currentQuestions.findIndex(function (item) {
      return item.id === questionId
    })

    if (removeIndex === -1) {
      return
    }

    const nextQuestions = currentQuestions.filter(function (item) {
      return item.id !== questionId
    })

    delete this.questionStateMap[questionId]

    if (!nextQuestions.length) {
      this.setData({
        questions: [],
        currentQuestion: null,
        currentIndex: 0,
        progress: 0,
        progressText: '0 / 0',
        userAnswer: '',
        selectedOption: '',
        selectedOptions: [],
        submitted: false,
        result: null,
        favorite: false,
        questionSheetItems: []
      })

      wx.showToast({
        title: '错题已全部掌握',
        icon: 'success'
      })
      return
    }

    const nextIndex = Math.min(removeIndex, nextQuestions.length - 1)
    const nextQuestion = nextQuestions[nextIndex]
    const nextState = cloneQuestionState(this.getQuestionState(nextQuestion))

    this.setData({
      questions: nextQuestions,
      currentIndex: nextIndex,
      currentQuestion: withOptionState(nextQuestion, nextState),
      progress: nextQuestions.length ? Math.round(((nextIndex + 1) / nextQuestions.length) * 100) : 0,
      progressText: (nextIndex + 1) + ' / ' + nextQuestions.length,
      userAnswer: nextState.userAnswer,
      selectedOption: nextState.selectedOption,
      selectedOptions: nextState.selectedOptions,
      submitted: !!nextState.submitted,
      result: nextState.result || null,
      currentQuestionHasAnswer: hasReferenceAnswer(nextQuestion),
      generatingAnalysis: !!nextState.generatingAnalysis,
      favorite: storage.isFavorite(nextQuestion.id),
      startedAt: nextState.startedAt || Date.now(),
      questionSheetItems: this.buildQuestionSheetItems(nextIndex)
    })
  },

  switchQuestion(index) {
    const question = this.data.questions[index]

    if (!question) {
      return
    }

    this.clearDoodleSilently()

    const state = this.getQuestionState(question)

    if (!state.startedAt) {
      state.startedAt = Date.now()
      this.questionStateMap[question.id] = state
    }

    this.setData({
      currentIndex: index,
      currentQuestion: withOptionState(question, state),
      progress: this.data.questions.length ? Math.round(((index + 1) / this.data.questions.length) * 100) : 0,
      progressText: (index + 1) + ' / ' + this.data.questions.length,
      userAnswer: state.userAnswer,
      selectedOption: state.selectedOption,
      selectedOptions: state.selectedOptions.slice(),
      submitted: !!state.submitted,
      result: state.result || null,
      currentQuestionHasAnswer: hasReferenceAnswer(question),
      generatingAnalysis: !!state.generatingAnalysis,
      favorite: storage.isFavorite(question.id),
      startedAt: state.startedAt,
      questionSheetItems: this.buildQuestionSheetItems(index)
    })
  },

  getDoodleContext() {
    if (!this.doodleContext) {
      this.doodleContext = wx.createCanvasContext('doodleCanvas', this)
    }

    return this.doodleContext
  },

  getDoodlePoint(event) {
    const touch = event && event.touches && event.touches[0]
    return {
      x: touch ? touch.x : 0,
      y: touch ? touch.y : 0
    }
  },

  drawDoodleSegment(fromPoint, toPoint, stroke) {
    const context = this.getDoodleContext()
    const width = Number(stroke.width) || 6

    if (stroke.tool === 'eraser') {
      context.clearRect(toPoint.x - width, toPoint.y - width, width * 2, width * 2)
      context.draw(true)
      return
    }

    context.setStrokeStyle(stroke.color || '#d64d50')
    context.setLineWidth(width)
    context.setLineCap('round')
    context.setLineJoin('round')
    context.beginPath()
    context.moveTo(fromPoint.x, fromPoint.y)
    context.lineTo(toPoint.x, toPoint.y)
    context.stroke()
    context.draw(true)
  },

  redrawDoodleCanvas() {
    const context = this.getDoodleContext()
    const canvasWidth = this.data.doodleCanvasWidth
    const canvasHeight = this.data.doodleCanvasHeight

    context.clearRect(0, 0, canvasWidth, canvasHeight)

    ;(this.doodleStrokes || []).forEach(function (stroke) {
      const points = stroke.points || []
      const width = Number(stroke.width) || 6

      if (!points.length) {
        return
      }

      if (stroke.tool === 'eraser') {
        points.forEach(function (point) {
          context.clearRect(point.x - width, point.y - width, width * 2, width * 2)
        })
        return
      }

      context.setStrokeStyle(stroke.color || '#d64d50')
      context.setLineWidth(width)
      context.setLineCap('round')
      context.setLineJoin('round')
      context.beginPath()
      context.moveTo(points[0].x, points[0].y)
      points.slice(1).forEach(function (point) {
        context.lineTo(point.x, point.y)
      })
      context.stroke()
    })

    context.draw(false)
  },

  clearDoodleSilently() {
    this.doodleStrokes = []
    this.currentDoodleStroke = null

    if (this.doodleContext) {
      this.doodleContext.clearRect(0, 0, this.data.doodleCanvasWidth, this.data.doodleCanvasHeight)
      this.doodleContext.draw(false)
    }
  },

  toggleDoodle() {
    const nextEnabled = !this.data.doodleEnabled

    this.setData({
      doodleEnabled: nextEnabled,
      doodleTool: nextEnabled ? this.data.doodleTool : 'pen'
    }, function () {
      if (nextEnabled) {
        this.getDoodleContext()
        this.redrawDoodleCanvas()
      }
    }.bind(this))
  },

  getDoodleFabPoint(event) {
    const touch = event && event.touches && event.touches[0]
    return {
      x: touch ? touch.clientX || touch.x || 0 : 0,
      y: touch ? touch.clientY || touch.y || 0 : 0
    }
  },

  onDoodleFabTouchStart(event) {
    const point = this.getDoodleFabPoint(event)
    this.doodleFabDrag = {
      startX: point.x,
      startY: point.y,
      baseLeft: this.data.doodleFabLeft,
      baseTop: this.data.doodleFabTop,
      moved: false
    }
  },

  onDoodleFabTouchMove(event) {
    if (!this.doodleFabDrag) {
      return
    }

    const point = this.getDoodleFabPoint(event)
    const deltaX = point.x - this.doodleFabDrag.startX
    const deltaY = point.y - this.doodleFabDrag.startY
    const fabSize = 20
    const maxLeft = Math.max(8, this.data.doodleCanvasWidth - fabSize - 8)
    const maxTop = Math.max(8, this.data.doodleCanvasHeight - fabSize - 8)
    const nextLeft = Math.min(maxLeft, Math.max(8, this.doodleFabDrag.baseLeft + deltaX))
    const nextTop = Math.min(maxTop, Math.max(8, this.doodleFabDrag.baseTop + deltaY))

    if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
      this.doodleFabDrag.moved = true
    }

    this.setData({
      doodleFabLeft: nextLeft,
      doodleFabTop: nextTop
    })
  },

  onDoodleFabTouchEnd() {
    const drag = this.doodleFabDrag
    this.doodleFabDrag = null

    if (!drag || !drag.moved) {
      this.toggleDoodle()
    }
  },

  closeDoodle() {
    this.setData({
      doodleEnabled: false,
      doodleTool: 'pen'
    })
  },

  setDoodleColor(event) {
    this.setData({
      doodleColor: event.currentTarget.dataset.color,
      doodleTool: 'pen'
    })
  },

  setDoodleWidth(event) {
    this.setData({
      doodleWidth: Number(event.currentTarget.dataset.width) || 6,
      doodleTool: 'pen'
    })
  },

  useDoodlePen() {
    this.setData({
      doodleTool: 'pen'
    })
  },

  useDoodleEraser() {
    this.setData({
      doodleTool: 'eraser'
    })
  },

  undoDoodle() {
    if (!this.doodleStrokes || !this.doodleStrokes.length) {
      return
    }

    this.doodleStrokes.pop()
    this.redrawDoodleCanvas()
  },

  clearDoodle() {
    this.clearDoodleSilently()
  },

  onDoodleTouchStart(event) {
    if (!this.data.doodleEnabled) {
      return
    }

    const point = this.getDoodlePoint(event)
    this.currentDoodleStroke = {
      tool: this.data.doodleTool,
      color: this.data.doodleColor,
      width: this.data.doodleTool === 'eraser' ? Math.max(18, this.data.doodleWidth * 2) : this.data.doodleWidth,
      points: [point]
    }
    this.drawDoodleSegment(point, point, this.currentDoodleStroke)
  },

  onDoodleTouchMove(event) {
    if (!this.data.doodleEnabled || !this.currentDoodleStroke) {
      return
    }

    const point = this.getDoodlePoint(event)
    const points = this.currentDoodleStroke.points
    const previousPoint = points[points.length - 1] || point

    points.push(point)
    this.drawDoodleSegment(previousPoint, point, this.currentDoodleStroke)
  },

  onDoodleTouchEnd() {
    if (!this.currentDoodleStroke) {
      return
    }

    this.doodleStrokes.push(this.currentDoodleStroke)
    this.currentDoodleStroke = null
  },

  applyCurrentState(patch) {
    const question = this.data.currentQuestion

    if (!question) {
      return
    }

    const nextState = this.saveQuestionState(question, patch)

    this.setData({
      userAnswer: nextState.userAnswer,
      selectedOption: nextState.selectedOption,
      selectedOptions: nextState.selectedOptions.slice(),
      submitted: !!nextState.submitted,
      result: nextState.result || null,
      currentQuestionHasAnswer: hasReferenceAnswer(question),
      generatingAnalysis: !!nextState.generatingAnalysis,
      currentQuestion: withOptionState(question, nextState),
      questionSheetItems: this.buildQuestionSheetItems(this.data.currentIndex)
    })

    this.syncStats()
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

    if (getQuestionType(question) === questionUtil.QUESTION_TYPES.MULTIPLE) {
      const selectedOptions = this.data.selectedOptions.slice()
      const index = selectedOptions.indexOf(value)

      if (index > -1) {
        selectedOptions.splice(index, 1)
      } else {
        selectedOptions.push(value)
      }

      selectedOptions.sort()

      this.applyCurrentState({
        selectedOptions: selectedOptions,
        userAnswer: selectedOptions.join(',')
      })
      return
    }

    this.applyCurrentState({
      selectedOption: value,
      userAnswer: value
    })
  },

  onAnswerInput(event) {
    this.applyCurrentState({
      userAnswer: event.detail.value
    })
  },

  toggleFavorite() {
    if (!this.data.currentQuestion) {
      return
    }

    ensureQuestionStored(this.data.currentQuestion)
    const favorite = storage.toggleFavorite(this.data.currentQuestion.id)
    this.setData({
      favorite: favorite,
      questionSheetItems: this.buildQuestionSheetItems(this.data.currentIndex)
    })

    wx.showToast({
      title: favorite ? '已收藏' : '已取消收藏',
      icon: 'none'
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
      return
    }

    wx.switchTab({
      url: '/pages/bank/index'
    })
  },

  openQuestionSheet() {
    this.setData({
      showQuestionSheet: true,
      questionSheetItems: this.buildQuestionSheetItems(this.data.currentIndex)
    })
  },

  closeQuestionSheet() {
    this.setData({
      showQuestionSheet: false
    })
  },

  jumpToQuestion(event) {
    const index = Number(event.currentTarget.dataset.index)

    this.closeQuestionSheet()
    this.switchQuestion(index)
  },

  buildQuizSummary() {
    const questionList = this.data.questions || []
    const states = questionList.map(function (question, index) {
      return {
        question: question,
        index: index,
        state: this.getQuestionState(question)
      }
    }, this)
    const answeredItems = states.filter(function (item) {
      return item.state.submitted && item.state.result && item.state.result.canJudge
    })
    const correctItems = answeredItems.filter(function (item) {
      return item.state.result.isCorrect
    })
    const wrongItems = answeredItems.filter(function (item) {
      return !item.state.result.isCorrect
    })
    const unansweredItems = states.filter(function (item) {
      return !item.state.submitted
    })
    const durationSeconds = Math.max(1, Math.round((Date.now() - this.quizStartedAt) / 1000))
    const answeredCount = answeredItems.length
    const correctCount = correctItems.length

    return {
      id: storage.createId('quiz_summary'),
      mode: this.data.mode,
      bankId: this.data.bankId,
      bankName: this.data.bank ? this.data.bank.name : '',
      total: questionList.length,
      answeredCount: answeredCount,
      correctCount: correctCount,
      wrongCount: wrongItems.length,
      unansweredCount: unansweredItems.length,
      accuracy: answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0,
      durationSeconds: durationSeconds,
      durationText: formatDuration(durationSeconds),
      wrongQuestionNumbers: wrongItems.map(function (item) {
        return item.index + 1
      }),
      reviewItems: states.filter(function (item) {
        return !item.state.submitted || (item.state.result && item.state.result.canJudge && !item.state.result.isCorrect)
      }).map(function (item) {
        return {
          questionId: item.question.id,
          questionNumber: item.index + 1,
          userAnswer: questionUtil.formatUserAnswerForStorage(getAnswerPayload(item.question, item.state)),
          isAnswered: hasAnswered(item.question, item.state),
          answeredAt: item.state.startedAt || Date.now()
        }
      }),
      createdAt: Date.now()
    }
  },

  submitCurrentSession() {
    const unansweredQuestions = (this.data.questions || []).filter(function (question) {
      const state = this.getQuestionState(question)
      return !state.submitted
    }, this)

    unansweredQuestions.forEach(function (question) {
      ensureQuestionStored(question)
      storage.addWrongQuestion({
        questionId: question.id,
        bankId: question.bankId,
        userAnswer: '',
        answer: questionUtil.formatAnswerForDisplay(question)
      })
    })

    const summary = this.buildQuizSummary()

    storage.set('LATEST_QUIZ_SUMMARY', summary)
    wx.navigateTo({
      url: '/pages/quiz-result/index'
    })
  },

  confirmSubmitCurrent() {
    wx.showModal({
      title: '提交练习',
      content: '提交后将结束本次刷题，未提交的题目会按未作答处理。',
      confirmText: '提交',
      cancelText: '继续作答',
      success: function (res) {
        if (!res.confirm) {
          return
        }

        this.closeQuestionSheet()
        this.submitCurrentSession()
      }.bind(this)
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
    const nextIndex = this.data.currentIndex + 1

    if (nextIndex >= this.data.questions.length) {
      if (this.data.isReviewMode) {
        wx.navigateBack({
          delta: 1
        })
        return
      }

      this.submitCurrentSession()
      return
    }

    this.switchQuestion(nextIndex)
  },

  submitAnswer() {
    if (this.data.isReviewMode) {
      return
    }

    const question = this.data.currentQuestion

    if (!question) {
      return
    }

    const state = this.getQuestionState(question)

    if (state.submitted) {
      return
    }

    if (!hasAnswered(question, state) && getQuestionType(question) !== questionUtil.QUESTION_TYPES.ESSAY) {
      wx.showToast({
        title: '请先作答',
        icon: 'none'
      })
      return
    }

    const answerPayload = getAnswerPayload(question, state)
    const storedUserAnswer = questionUtil.formatUserAnswerForStorage(answerPayload)
    const questionAnalysis = trim(question.analysis)
    const result = Object.assign({}, questionUtil.judgeAnswer(question, answerPayload), {
      analysis: questionAnalysis,
      analysisSource: questionAnalysis ? (question.analysisSource === 'ai' ? 'ai' : 'manual') : '',
      userAnswerText: storedUserAnswer || '未作答'
    })
    const duration = Math.max(1, Math.round((Date.now() - (state.startedAt || Date.now())) / 1000))
    const isCorrect = result.canJudge ? result.isCorrect : false

    storage.addStudyRecord({
      questionId: question.id,
      bankId: question.bankId,
      userAnswer: storedUserAnswer,
      isCorrect: isCorrect,
      duration: duration,
      answeredAt: Date.now()
    })

    if (this.data.mode === 'bank' && this.data.bankId) {
      storage.recordRecentPracticeBank(this.data.bankId)
    }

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

    this.applyCurrentState({
      submitted: true,
      generatingAnalysis: false,
      result: result
    })

    if (this.data.mode === 'wrong' && result.canJudge && result.isCorrect) {
      wx.showToast({
        title: '已移出错题本',
        icon: 'success'
      })

      setTimeout(function () {
        this.removeQuestionFromWrongMode(question.id)
      }.bind(this), 350)
    }
  },

  generateAiAnalysisLegacy() {
    if (this.data.isReviewMode || this.data.generatingAnalysis) {
      return
    }

    const question = this.data.currentQuestion
    const result = this.data.result

    if (
      !question ||
      !this.data.submitted ||
      !result ||
      (String(result.analysis || '').trim() && hasReferenceAnswer(question))
    ) {
      return
    }

    this.applyCurrentState({
      generatingAnalysis: true
    })

    bankCloudService.generateQuestionAnalyses({
      bankName: this.data.bank ? this.data.bank.name : '',
      questions: [question]
    }).then(function (res) {
      const generatedQuestion = res && Array.isArray(res.questions) ? res.questions[0] : null
      const generatedAnalysis = String(generatedQuestion && generatedQuestion.analysis || '').trim()

      if (!generatedAnalysis) {
        wx.showToast({
          title: '暂未生成解析',
          icon: 'none'
        })
        this.applyCurrentState({
          generatingAnalysis: false
        })
        return
      }

      const nextQuestion = Object.assign({}, question, {
        analysis: generatedAnalysis,
        analysisSource: 'ai'
      })
      const nextResult = Object.assign({}, result, {
        analysis: generatedAnalysis,
        analysisSource: 'ai'
      })
      const nextQuestions = this.data.questions.slice()
      nextQuestions[this.data.currentIndex] = nextQuestion

      ensureQuestionStored(nextQuestion)
      if (nextQuestion.bankId && nextQuestion.id) {
        bankCloudService.updateQuestionAnalyses({
          bankId: nextQuestion.bankId,
          questions: [{
            id: nextQuestion.id,
            analysis: generatedAnalysis,
            analysisSource: 'ai'
          }]
        }).catch(function (syncError) {
          console.warn('updateQuestionAnalyses failed', syncError)
        })
      }

      this.saveQuestionState(question, {
        result: nextResult,
        generatingAnalysis: false
      })
      this.questionStateMap[nextQuestion.id] = this.questionStateMap[question.id]

      this.setData({
        questions: nextQuestions,
        currentQuestion: withOptionState(nextQuestion, this.getQuestionState(nextQuestion)),
        result: nextResult,
        currentQuestionHasAnswer: hasReferenceAnswer(nextQuestion),
        generatingAnalysis: false,
        questionSheetItems: this.buildQuestionSheetItems(this.data.currentIndex)
      })
    }.bind(this)).catch(function (error) {
      console.warn('generateAiAnalysis failed', error)
      wx.showToast({
        title: '生成失败，请稍后重试',
        icon: 'none'
      })
      this.applyCurrentState({
        generatingAnalysis: false
      })
    }.bind(this))
  },

  finishQuiz() {
    if (this.data.isReviewMode) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    this.submitCurrentSession()
  },

  goUpload() {
    wx.navigateTo({
      url: '/pages/upload/index'
    })
  },

  generateAiAnalysis() {
    if (this.data.isReviewMode || this.data.generatingAnalysis) {
      return
    }

    const question = this.data.currentQuestion
    const result = this.data.result

    if (
      !question ||
      !this.data.submitted ||
      !result ||
      (String(result.analysis || '').trim() && hasReferenceAnswer(question))
    ) {
      return
    }

    this.applyCurrentState({
      generatingAnalysis: true
    })

    bankCloudService.generateQuestionAnalyses({
      bankName: this.data.bank ? this.data.bank.name : '',
      questions: [question]
    }).then(function (res) {
      const generatedQuestion = res && Array.isArray(res.questions) ? res.questions[0] : null
      const generatedAnalysis = String(generatedQuestion && generatedQuestion.analysis || '').trim()
      const generatedHasAnswer = hasReferenceAnswer(generatedQuestion)

      if (!generatedAnalysis && !generatedHasAnswer) {
        wx.showToast({
          title: '暂未生成答案或解析',
          icon: 'none'
        })
        this.applyCurrentState({
          generatingAnalysis: false
        })
        return
      }

      const nextQuestion = normalizeQuestionForQuiz(Object.assign({}, question, {
        answer: generatedHasAnswer ? generatedQuestion.answer : question.answer,
        answerText: generatedHasAnswer ? generatedQuestion.answerText : question.answerText,
        blankCount: generatedQuestion && generatedQuestion.blankCount ? generatedQuestion.blankCount : question.blankCount,
        analysis: generatedAnalysis || question.analysis,
        analysisSource: generatedAnalysis ? 'ai' : question.analysisSource
      }))
      const currentState = this.getQuestionState(question)
      const nextJudgedResult = questionUtil.judgeAnswer(nextQuestion, getAnswerPayload(nextQuestion, currentState))
      const nextResult = Object.assign({}, result, {
        canJudge: nextJudgedResult.canJudge,
        isCorrect: nextJudgedResult.canJudge ? nextJudgedResult.isCorrect : result.isCorrect,
        correctAnswer: nextJudgedResult.correctAnswer || result.correctAnswer || questionUtil.formatAnswerForDisplay(nextQuestion),
        correctAnswerList: nextJudgedResult.correctAnswerList || result.correctAnswerList || [],
        analysis: generatedAnalysis || result.analysis,
        analysisSource: generatedAnalysis ? 'ai' : result.analysisSource
      })
      const nextQuestions = this.data.questions.slice()
      nextQuestions[this.data.currentIndex] = nextQuestion

      ensureQuestionStored(nextQuestion)
      if (nextQuestion.bankId && nextQuestion.id) {
        bankCloudService.updateQuestionAnalyses({
          bankId: nextQuestion.bankId,
          questions: [{
            id: nextQuestion.id,
            answer: nextQuestion.answer,
            answerText: nextQuestion.answerText,
            blankCount: nextQuestion.blankCount,
            analysis: nextQuestion.analysis,
            analysisSource: nextQuestion.analysisSource || 'ai'
          }]
        }).catch(function (syncError) {
          console.warn('updateQuestionAnalyses failed', syncError)
        })
      }

      this.saveQuestionState(question, {
        result: nextResult,
        generatingAnalysis: false
      })
      this.questionStateMap[nextQuestion.id] = this.questionStateMap[question.id]

      this.setData({
        questions: nextQuestions,
        currentQuestion: withOptionState(nextQuestion, this.getQuestionState(nextQuestion)),
        result: nextResult,
        generatingAnalysis: false,
        questionSheetItems: this.buildQuestionSheetItems(this.data.currentIndex)
      })
    }.bind(this)).catch(function (error) {
      console.warn('generateAiAnalysis failed', error)
      wx.showToast({
        title: '生成失败，请稍后重试',
        icon: 'none'
      })
      this.applyCurrentState({
        generatingAnalysis: false
      })
    }.bind(this))
  }
})

