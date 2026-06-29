const storage = require('../../utils/storage')
const bankCloudService = require('../../services/bankCloudService')
const questionUtil = require('../../utils/question')

const TYPE_OPTIONS = [
  { label: '单选题', value: 'single', typeLabel: '选择题' },
  { label: '多选题', value: 'multiple', typeLabel: '选择题' },
  { label: '判断题', value: 'judge', typeLabel: '判断题' },
  { label: '填空题', value: 'fill', typeLabel: '填空题' },
  { label: '问答题', value: 'essay', typeLabel: '简答题' }
]

const TAB_ORDER = ['single', 'multiple', 'judge', 'fill', 'essay']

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
      navTop: statusBarHeight + 24
    }
  }

  return {
    statusBarHeight: statusBarHeight,
    navHeight: statusBarHeight + menuButton.height + (menuButton.top - statusBarHeight) * 2,
    navTop: menuButton.top
  }
}

function getTypeOption(type) {
  return TYPE_OPTIONS.find(function (item) {
    return item.value === type
  }) || TYPE_OPTIONS[0]
}

function formatQuestionTitle(question, index) {
  return Object.assign({}, questionUtil.decorateQuestion(Object.assign({}, question, {
    sort: index
  })), {
    order: index + 1,
    typeText: getTypeOption(question.type).label,
    answerText: questionUtil.formatAnswerForDisplay(question) || '',
    answerOrdered: !!question.answerOrdered,
    caseSensitive: !!question.caseSensitive
  })
}

function splitFillAnswers(answer) {
  if (Array.isArray(answer)) {
    return answer.slice()
  }

  return String(answer || '')
    .split(/[\n,;，；]+/)
    .map(function (item) {
      return item.trim()
    })
    .filter(Boolean)
}

function buildJudgeEditorOptions(answerList) {
  const selectedAnswers = Array.isArray(answerList) ? answerList : [answerList]
  return [{
    id: storage.createId('option'),
    key: 'A',
    text: '正确',
    checked: selectedAnswers.indexOf('A') > -1 || selectedAnswers.indexOf('正确') > -1
  }, {
    id: storage.createId('option'),
    key: 'B',
    text: '错误',
    checked: selectedAnswers.indexOf('B') > -1 || selectedAnswers.indexOf('错误') > -1
  }]
}

function buildTabs(questions) {
  const tabs = [{
    key: 'all',
    label: '全部',
    count: questions.length
  }]

  TAB_ORDER.forEach(function (type) {
    const count = questions.filter(function (item) {
      return item.type === type
    }).length

    if (count > 0) {
      tabs.push({
        key: type,
        label: getTypeOption(type).label,
        count: count
      })
    }
  })

  return tabs
}

function getFilteredQuestions(questions, tabKey) {
  if (tabKey === 'all') {
    return questions
  }

  return questions.filter(function (item) {
    return item.type === tabKey
  })
}

function createChoiceEditor(question) {
  const answerList = Array.isArray(question.answer) ? question.answer : [question.answer]
  const optionSource = question.type === questionUtil.QUESTION_TYPES.JUDGE
    ? buildJudgeEditorOptions(answerList)
    : (question.optionList && question.optionList.length ? question.optionList : [{
      key: 'A',
      text: '选项一'
    }, {
      key: 'B',
      text: '选项二'
    }]).map(function (item, index) {
      return {
        id: storage.createId('option'),
        key: item.key || String.fromCharCode(65 + index),
        text: item.text || '',
        checked: answerList.indexOf(item.key || String.fromCharCode(65 + index)) > -1
      }
    })

  const normalizedOptionSource = question.type === questionUtil.QUESTION_TYPES.JUDGE
    ? optionSource
    : optionSource.map(function (item) {
      return {
        id: item.id,
        key: item.key,
        text: item.text,
        checked: item.checked
      }
    })

  return {
    id: question.id,
    type: question.type,
    typeIndex: TYPE_OPTIONS.findIndex(function (item) {
      return item.value === question.type
    }),
    typeText: getTypeOption(question.type).label,
    title: question.title,
    options: normalizedOptionSource,
    answerItems: [],
    answerText: question.answerText || '',
    answerOrdered: !!question.answerOrdered,
    caseSensitive: !!question.caseSensitive,
    analysis: question.analysis || '',
    analysisSource: question.analysisSource || '',
    materialLabel: question.materialLabel || '',
    materialTitle: question.materialTitle || '',
    materialContent: question.materialContent || ''
  }
}

function createFillEditor(question) {
  const answers = splitFillAnswers(question.answer)

  return {
    id: question.id,
    type: question.type,
    typeIndex: TYPE_OPTIONS.findIndex(function (item) {
      return item.value === question.type
    }),
    typeText: getTypeOption(question.type).label,
    title: question.title,
    options: [],
    answerItems: (answers.length ? answers : ['']).map(function (item) {
      return {
        id: storage.createId('answer'),
        text: item
      }
    }),
    answerText: question.answerText || '',
    answerOrdered: !!question.answerOrdered,
    caseSensitive: !!question.caseSensitive,
    analysis: question.analysis || '',
    analysisSource: question.analysisSource || '',
    materialLabel: question.materialLabel || '',
    materialTitle: question.materialTitle || '',
    materialContent: question.materialContent || ''
  }
}

function createEssayEditor(question) {
  return {
    id: question.id,
    type: question.type,
    typeIndex: TYPE_OPTIONS.findIndex(function (item) {
      return item.value === question.type
    }),
    typeText: getTypeOption(question.type).label,
    title: question.title,
    options: [],
    answerItems: [],
    answerText: question.answerText || '',
    answerOrdered: false,
    caseSensitive: false,
    analysis: question.analysis || '',
    analysisSource: question.analysisSource || '',
    materialLabel: question.materialLabel || '',
    materialTitle: question.materialTitle || '',
    materialContent: question.materialContent || ''
  }
}

function createEditorFromQuestion(question) {
  if (question.type === questionUtil.QUESTION_TYPES.FILL) {
    return createFillEditor(question)
  }

  if (
    question.type === questionUtil.QUESTION_TYPES.SINGLE ||
    question.type === questionUtil.QUESTION_TYPES.MULTIPLE ||
    question.type === questionUtil.QUESTION_TYPES.JUDGE
  ) {
    return createChoiceEditor(question)
  }

  return createEssayEditor(question)
}

function buildQuestionFromEditor(editor) {
  const typeOption = getTypeOption(editor.type)
  const raw = {
    id: editor.id,
    type: editor.type,
    typeLabel: typeOption.typeLabel,
    title: String(editor.title || '').trim(),
    analysis: String(editor.analysis || '').trim(),
    analysisSource: String(editor.analysis || '').trim()
      ? (editor.analysisSource === 'ai' ? 'ai' : 'manual')
      : '',
    materialLabel: String(editor.materialLabel || '').trim(),
    materialTitle: String(editor.materialTitle || '').trim(),
    materialContent: String(editor.materialContent || '').trim(),
    answerOrdered: !!editor.answerOrdered,
    caseSensitive: !!editor.caseSensitive
  }

  if (
    editor.type === questionUtil.QUESTION_TYPES.SINGLE ||
    editor.type === questionUtil.QUESTION_TYPES.MULTIPLE ||
    editor.type === questionUtil.QUESTION_TYPES.JUDGE
  ) {
    const options = (editor.options || []).map(function (item, index) {
      return String.fromCharCode(65 + index) + '. ' + String(item.text || '').trim()
    }).filter(function (item) {
      return item.replace(/^[A-H]\.\s*/, '').trim()
    })
    const checkedKeys = (editor.options || []).filter(function (item) {
      return item.checked
    }).map(function (item) {
      return item.key
    })

    raw.options = options
    if (editor.type === questionUtil.QUESTION_TYPES.MULTIPLE) {
      raw.answer = checkedKeys
      raw.answerText = checkedKeys.join('、')
    } else {
      raw.answer = checkedKeys[0] || ''
      raw.answerText = checkedKeys[0] || ''
    }
  } else if (editor.type === questionUtil.QUESTION_TYPES.FILL) {
    const answers = (editor.answerItems || []).map(function (item) {
      return String(item.text || '').trim()
    }).filter(Boolean)
    raw.answer = answers
    raw.answerText = answers.join(' / ')
    raw.blankCount = answers.length
  } else {
    raw.answer = String(editor.answerText || '').trim()
    raw.answerText = String(editor.answerText || '').trim()
  }

  return questionUtil.normalizeQuestion(raw, '', 0)
}

function createEmptyQuestion(type) {
  const targetType = type || questionUtil.QUESTION_TYPES.SINGLE
  const option = getTypeOption(targetType)

  return formatQuestionTitle(questionUtil.normalizeQuestion({
    id: storage.createId('draft_question'),
    type: targetType,
    typeLabel: option.typeLabel,
    title: targetType === questionUtil.QUESTION_TYPES.FILL ? '新的填空题题干' : '新题目',
    options: targetType === questionUtil.QUESTION_TYPES.FILL || targetType === questionUtil.QUESTION_TYPES.ESSAY
      ? []
      : ['A. 选项一', 'B. 选项二', 'C. 选项三', 'D. 选项四'],
    answer: targetType === questionUtil.QUESTION_TYPES.FILL ? ['答案'] : (targetType === questionUtil.QUESTION_TYPES.ESSAY ? '参考答案' : 'A'),
    answerText: targetType === questionUtil.QUESTION_TYPES.FILL ? '答案' : (targetType === questionUtil.QUESTION_TYPES.ESSAY ? '参考答案' : 'A'),
    analysis: '',
    analysisSource: '',
    materialLabel: '',
    materialTitle: '',
    materialContent: ''
  }, '', 0), 0)
}

function hasQuestionContentForAi(question) {
  if (!question) {
    return false
  }

  const title = String(question.title || '').trim()
  const answerText = String(question.answerText || '').trim()
  const optionCount = Array.isArray(question.options)
    ? question.options.filter(function (item) {
      return String(item || '').replace(/^[A-H]\.\s*/, '').trim()
    }).length
    : 0
  const answerItemCount = Array.isArray(question.answerItems)
    ? question.answerItems.filter(function (item) {
      return String((item && item.text) || '').trim()
    }).length
    : 0

  return !!(title && (answerText || optionCount || answerItemCount))
}

function hasReferenceAnswer(question) {
  if (!question) {
    return false
  }

  if (Array.isArray(question.answer)) {
    return question.answer.map(function (item) {
      return String(item || '').trim()
    }).filter(Boolean).length > 0
  }

  return !!String(question.answer || question.answerText || '').trim()
}

function needsAiCompletion(question) {
  return !hasReferenceAnswer(question) && !String(question && question.analysis || '').trim()
}

Page({
  data: {
    draftId: '',
    bankName: '',
    bankDescription: '',
    targetBankId: '',
    targetBankName: '',
    questions: [],
    filteredQuestions: [],
    tabs: [],
    activeTab: 'all',
    statusBarHeight: 20,
    navHeight: 108,
    navTop: 44,
    showEditor: false,
    editor: null,
    typeOptions: TYPE_OPTIONS,
    importing: false,
    editorGeneratingAnalysis: false
  },

  onLoad() {
    this.setData(getNavMetrics())
  },

  onShow() {
    storage.initStorage()
    this.loadDraft()
  },

  loadDraft() {
    const draft = storage.getImportDraft()

    if (!draft || !draft.questions || !draft.questions.length) {
      wx.showToast({
        title: '草稿不存在',
        icon: 'none'
      })
      setTimeout(function () {
        wx.navigateBack({
          delta: 1
        })
      }, 400)
      return
    }

    const questions = draft.questions.map(formatQuestionTitle)
    const tabs = buildTabs(questions)

    this.setData({
      draftId: draft.id,
      bankName: draft.bank.name || '题库草稿',
      bankDescription: draft.bank.description || '',
      targetBankId: draft.targetBankId || '',
      targetBankName: draft.targetBankName || '',
      questions: questions,
      tabs: tabs,
      activeTab: 'all',
      filteredQuestions: questions
    })
  },

  refreshQuestionView(questions, activeTab) {
    const nextQuestions = questions.map(formatQuestionTitle)
    const tabs = buildTabs(nextQuestions)
    const nextTab = tabs.some(function (item) {
      return item.key === activeTab
    }) ? activeTab : 'all'

    this.setData({
      questions: nextQuestions,
      tabs: tabs,
      activeTab: nextTab,
      filteredQuestions: getFilteredQuestions(nextQuestions, nextTab)
    })
  },

  persistDraft(nextQuestions) {
    const current = storage.getImportDraft()
    if (!current) {
      return
    }

    storage.saveImportDraft(Object.assign({}, current, {
      bank: Object.assign({}, current.bank, {
        name: this.data.bankName,
        description: this.data.bankDescription
      }),
      targetBankId: this.data.targetBankId,
      targetBankName: this.data.targetBankName,
      questions: nextQuestions.map(function (item) {
        return buildQuestionFromEditor(createEditorFromQuestion(item))
      })
    }))
  },

  goBack() {
    wx.navigateBack({
      delta: 1
    })
  },

  switchTab(event) {
    const key = event.currentTarget.dataset.key
    this.setData({
      activeTab: key,
      filteredQuestions: getFilteredQuestions(this.data.questions, key)
    })
  },

  openEditor(event) {
    const questionId = event.currentTarget.dataset.id
    const question = this.data.questions.find(function (item) {
      return item.id === questionId
    })

    if (!question) {
      return
    }

    this.setData({
      showEditor: true,
      editor: createEditorFromQuestion(question)
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  tryGenerateEditorAnalysis() {
    const editor = this.data.editor

    if (
      !editor ||
      this.data.editorGeneratingAnalysis ||
      String(editor.analysis || '').trim() ||
      !hasQuestionContentForAi(editor)
    ) {
      return
    }

    const draftQuestion = buildQuestionFromEditor(editor)

    this.setData({
      editorGeneratingAnalysis: true
    })

    bankCloudService.generateQuestionAnalyses({
      bankName: this.data.bankName || '导入题库',
      questions: [draftQuestion]
    }).then(function (res) {
      const generatedQuestion = res && Array.isArray(res.questions) ? res.questions[0] : null
      const generatedAnalysis = generatedQuestion ? String(generatedQuestion.analysis || '').trim() : ''

      if (!generatedAnalysis) {
        return
      }

      if (!this.data.editor || String(this.data.editor.analysis || '').trim()) {
        return
      }

      this.setData({
        'editor.analysis': generatedAnalysis,
        'editor.analysisSource': 'ai'
      })
    }.bind(this)).catch(function (error) {
      console.warn('tryGenerateEditorAnalysis failed', error)
    }).finally(function () {
      this.setData({
        editorGeneratingAnalysis: false
      })
    }.bind(this))
  },

  closeEditor() {
    this.setData({
      showEditor: false,
      editor: null,
      editorGeneratingAnalysis: false
    })
  },

  removeQuestion(event) {
    const questionId = event.currentTarget.dataset.id
    const questions = this.data.questions.filter(function (item) {
      return item.id !== questionId
    })

    this.persistDraft(questions)
    this.refreshQuestionView(questions, this.data.activeTab)
    wx.showToast({
      title: '已删除',
      icon: 'success'
    })
  },

  deleteEditingQuestion() {
    if (!this.data.editor) {
      return
    }

    const questionId = this.data.editor.id
    const questions = this.data.questions.filter(function (item) {
      return item.id !== questionId
    })

    this.closeEditor()
    this.persistDraft(questions)
    this.refreshQuestionView(questions, this.data.activeTab)
    wx.showToast({
      title: '已删除',
      icon: 'success'
    })
  },

  addQuestion() {
    const question = createEmptyQuestion(this.data.activeTab === 'all' ? questionUtil.QUESTION_TYPES.SINGLE : this.data.activeTab)
    const questions = this.data.questions.concat(question)
    this.persistDraft(questions)
    this.refreshQuestionView(questions, this.data.activeTab)
    this.setData({
      showEditor: true,
      editor: createEditorFromQuestion(question)
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  onEditorTypeChange(event) {
    const index = Number(event.detail.value || 0)
    const option = TYPE_OPTIONS[index] || TYPE_OPTIONS[0]
    const current = this.data.editor || createEditorFromQuestion(createEmptyQuestion(option.value))
    const currentChoiceOptions = (current.options || []).map(function (item, optionIndex) {
      return String.fromCharCode(65 + optionIndex) + '. ' + (item.text || '')
    }).filter(Boolean)
    const baseQuestion = questionUtil.normalizeQuestion({
      id: current.id,
      type: option.value,
      typeLabel: option.typeLabel,
      title: current.title,
      options: option.value === questionUtil.QUESTION_TYPES.FILL || option.value === questionUtil.QUESTION_TYPES.ESSAY
        ? []
        : (option.value === questionUtil.QUESTION_TYPES.JUDGE
          ? ['A. 正确', 'B. 错误']
          : (currentChoiceOptions.length ? currentChoiceOptions : ['A. 选项一', 'B. 选项二', 'C. 选项三', 'D. 选项四'])),
      answer: option.value === questionUtil.QUESTION_TYPES.FILL
        ? ['答案']
        : (option.value === questionUtil.QUESTION_TYPES.ESSAY
          ? current.answerText
          : 'A'),
      answerText: option.value === questionUtil.QUESTION_TYPES.FILL
        ? '答案'
        : (option.value === questionUtil.QUESTION_TYPES.ESSAY
          ? current.answerText
          : 'A'),
      analysis: current.analysis,
      materialLabel: current.materialLabel,
      materialTitle: current.materialTitle,
      materialContent: current.materialContent,
      answerOrdered: current.answerOrdered,
      caseSensitive: current.caseSensitive
    }, '', 0)
    const converted = createEditorFromQuestion(baseQuestion)

    this.setData({
      editor: converted
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  onEditorTitleInput(event) {
    this.setData({
      'editor.title': event.detail.value
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  onEditorAnalysisInput(event) {
    this.setData({
      'editor.analysis': event.detail.value,
      'editor.analysisSource': event.detail.value ? 'manual' : ''
    })
  },

  onEditorMaterialLabelInput(event) {
    this.setData({
      'editor.materialLabel': event.detail.value
    })
  },

  onEditorMaterialTitleInput(event) {
    this.setData({
      'editor.materialTitle': event.detail.value
    })
  },

  onEditorMaterialContentInput(event) {
    this.setData({
      'editor.materialContent': event.detail.value
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  onOptionInput(event) {
    const index = Number(event.currentTarget.dataset.index)
    const options = (this.data.editor.options || []).slice()
    options[index] = Object.assign({}, options[index], {
      text: event.detail.value
    })

    this.setData({
      'editor.options': options
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  toggleOptionAnswer(event) {
    const index = Number(event.currentTarget.dataset.index)
    const editor = this.data.editor
    const type = editor.type
    const options = (editor.options || []).map(function (item, optionIndex) {
      if (type === questionUtil.QUESTION_TYPES.MULTIPLE) {
        return Object.assign({}, item, {
          checked: optionIndex === index ? !item.checked : item.checked
        })
      }

      return Object.assign({}, item, {
        checked: optionIndex === index
      })
    })

    this.setData({
      'editor.options': options
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  addChoiceOption() {
    const options = (this.data.editor.options || []).slice()
    const key = String.fromCharCode(65 + options.length)

    options.push({
      id: storage.createId('option'),
      key: key,
      text: '',
      checked: false
    })

    this.setData({
      'editor.options': options
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  removeChoiceOption(event) {
    const index = Number(event.currentTarget.dataset.index)
    const options = (this.data.editor.options || []).slice()

    if (options.length <= 2 && this.data.editor.type !== questionUtil.QUESTION_TYPES.JUDGE) {
      wx.showToast({
        title: '至少保留两个选项',
        icon: 'none'
      })
      return
    }

    options.splice(index, 1)
    const normalized = options.map(function (item, optionIndex) {
      return Object.assign({}, item, {
        key: String.fromCharCode(65 + optionIndex)
      })
    })

    this.setData({
      'editor.options': normalized
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  onFillAnswerInput(event) {
    const index = Number(event.currentTarget.dataset.index)
    const answerItems = (this.data.editor.answerItems || []).slice()
    answerItems[index] = Object.assign({}, answerItems[index], {
      text: event.detail.value
    })

    this.setData({
      'editor.answerItems': answerItems
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  addFillAnswer() {
    const answerItems = (this.data.editor.answerItems || []).slice()
    answerItems.push({
      id: storage.createId('answer'),
      text: ''
    })

    this.setData({
      'editor.answerItems': answerItems
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  removeFillAnswer(event) {
    const index = Number(event.currentTarget.dataset.index)
    const answerItems = (this.data.editor.answerItems || []).slice()

    if (answerItems.length <= 1) {
      wx.showToast({
        title: '至少保留一个答案',
        icon: 'none'
      })
      return
    }

    answerItems.splice(index, 1)
    this.setData({
      'editor.answerItems': answerItems
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  toggleAnswerOrdered() {
    this.setData({
      'editor.answerOrdered': !this.data.editor.answerOrdered
    })
  },

  toggleCaseSensitive() {
    this.setData({
      'editor.caseSensitive': !this.data.editor.caseSensitive
    })
  },

  onEssayAnswerInput(event) {
    this.setData({
      'editor.answerText': event.detail.value
    }, function () {
      this.tryGenerateEditorAnalysis()
    }.bind(this))
  },

  saveQuestion() {
    const editor = this.data.editor

    if (!editor || !String(editor.title || '').trim()) {
      wx.showToast({
        title: '题干不能为空',
        icon: 'none'
      })
      return
    }

    const question = formatQuestionTitle(buildQuestionFromEditor(editor), 0)
    const questions = this.data.questions.map(function (item) {
      return item.id === question.id ? question : item
    })

    this.closeEditor()
    this.persistDraft(questions)
    this.refreshQuestionView(questions, this.data.activeTab)
    wx.showToast({
      title: '保存成功',
      icon: 'success'
    })
  },

  confirmImport() {
    if (this.data.importing) {
      return
    }

    if (!this.data.questions.length) {
      wx.showToast({
        title: '没有可上传的题目',
        icon: 'none'
      })
      return
    }

    this.setData({
      importing: true
    })

    const bankName = String(this.data.bankName || '').trim() || '导入题库'
    const targetBankId = this.data.targetBankId || ''
    const draft = storage.getImportDraft() || {}
    const isAiImport = draft.importMode === 'ai'
    const existingQuestions = targetBankId ? storage.getQuestionsByBankId(targetBankId) : []
    const normalizedQuestions = this.data.questions.map(function (question, index) {
      return questionUtil.normalizeQuestion(
        buildQuestionFromEditor(createEditorFromQuestion(question)),
        targetBankId,
        existingQuestions.length + index
      )
    })
    let latestQuestionsToSave = existingQuestions.concat(normalizedQuestions)

    const finishSuccess = function () {
      storage.saveSettings({
        uploadBankId: ''
      })
      storage.clearImportDraft()

      const hasCompletionTask = latestQuestionsToSave.some(needsAiCompletion)
      wx.showModal({
        title: '导入完成',
        content: hasCompletionTask
          ? '成功导入 ' + latestQuestionsToSave.length + ' 题。AI 正在后台补全答案和解析，完成前暂不能刷题，完成后会通知你。'
          : '成功导入 ' + latestQuestionsToSave.length + ' 题',
        showCancel: false,
        success: function () {
          wx.switchTab({
            url: '/pages/bank/index'
          })
        }
      })
    }

    const finishFail = () => {
      this.setData({
        importing: false
      })
    }

    const prepareQuestions = function () {
      return Promise.resolve(normalizedQuestions.map(function (question, index) {
        return questionUtil.normalizeQuestion(question, targetBankId, existingQuestions.length + index)
      }))
    }

    prepareQuestions().then(function (preparedQuestions) {
      latestQuestionsToSave = existingQuestions.concat(preparedQuestions)
      const completionMissingCount = latestQuestionsToSave.filter(needsAiCompletion).length
      const needsCompletion = completionMissingCount > 0

      if (needsCompletion && !storage.isLoggedIn()) {
        this.setData({
          importing: false
        })
        wx.showModal({
          title: '需要登录',
          content: '这批题目需要后台 AI 补全答案和解析。请先登录微信账号后再上传，补全完成前题库会暂时锁定。',
          showCancel: false
        })
        return null
      }

      if (storage.isLoggedIn()) {
        return bankCloudService.importQuestions({
          bankId: targetBankId,
          bank: {
            id: targetBankId,
            name: bankName,
            description: this.data.bankDescription,
            createdAt: Date.now(),
            sourceType: 'user',
            importMode: needsCompletion ? 'ai_completion' : (isAiImport ? 'ai' : 'template'),
            aiCompletionStatus: needsCompletion ? 'processing' : 'ready',
            aiCompletionMissingCount: completionMissingCount,
            aiCompletionUpdatedAt: needsCompletion ? Date.now() : 0,
            aiCompletionCompletedAt: needsCompletion ? 0 : Date.now(),
            aiCompletionError: ''
          },
          questions: latestQuestionsToSave
        }).then(function (result) {
          const importedBankId = result && result.bankId ? result.bankId : targetBankId
          if (needsCompletion && importedBankId) {
            bankCloudService.completeBankAiQuestions(importedBankId).then(function () {
              return bankCloudService.getBanks()
            }).catch(function (error) {
              console.warn('completeBankAiQuestions failed', error)
            })
          }
          finishSuccess()
        }.bind(this))
      }

      let bankId = targetBankId
      if (!bankId) {
        const bank = storage.upsertBank({
          name: bankName,
          description: this.data.bankDescription,
          questionCount: 0
        })
        bankId = bank.id
      } else if (storage.getBankById(bankId)) {
        storage.upsertBank(Object.assign({}, storage.getBankById(bankId), {
          description: this.data.bankDescription || storage.getBankById(bankId).description || ''
        }))
      }

      storage.saveQuestionsForBank(bankId, latestQuestionsToSave.map(function (question, index) {
        return Object.assign({}, question, {
          bankId: bankId,
          sort: index
        })
      }))
      storage.upsertBank(Object.assign({}, storage.getBankById(bankId), {
        importMode: needsCompletion ? 'ai_completion' : (isAiImport ? 'ai' : 'template'),
        aiCompletionStatus: needsCompletion ? 'processing' : 'ready',
        aiCompletionMissingCount: completionMissingCount,
        aiCompletionUpdatedAt: Date.now(),
        aiCompletionCompletedAt: needsCompletion ? 0 : Date.now(),
        aiCompletionError: needsCompletion ? 'LOCAL_AI_COMPLETION_REQUIRES_LOGIN' : ''
      }))
      finishSuccess()
      return null
    }.bind(this)).catch(function (error) {
      console.error('导入题库失败', error)
      finishFail()
      wx.showToast({
        title: '导入失败，请重试',
        icon: 'none'
      })
    })
  }
})
