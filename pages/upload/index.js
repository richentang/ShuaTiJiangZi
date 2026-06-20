const storage = require('../../utils/storage')
const questionUtil = require('../../utils/question')
const importService = require('../../services/importService')

const SAMPLE_TEXT = [
  '选择题',
  '1. JavaScript 中声明常量使用哪个关键字？C',
  'A. var',
  'B. let',
  'C. const',
  'D. function',
  '解析：const 用于声明常量。',
  '',
  '判断题',
  '1. 微信小程序页面通常由 WXML、WXSS、JS、JSON 四类文件组成。（正确）',
  '',
  '填空题',
  '1. typeof null 的结果是（object）',
  '2. 小程序同步写入本地缓存的 API 是（wx.setStorageSync）',
  '',
  '名词解释',
  '1. 闭包：函数可以访问并记住其词法作用域中的外部变量。',
  '',
  '简答题',
  '1. 简述微信小程序页面由哪些文件组成。',
  '答案：一个页面通常由 WXML、WXSS、JS、JSON 四类文件组成，分别负责结构、样式、逻辑和页面配置。'
].join('\n')

function stripExt(fileName) {
  return String(fileName || '导入题库').replace(/\.[^.]+$/, '')
}

function buildDraftPayload(page, parsed) {
  const targetBankId = page.data.selectedBankId || ''
  const targetBank = targetBankId ? storage.getBankById(targetBankId) : null

  return {
    id: storage.createId('draft'),
    sourceText: page.data.importText,
    targetBankId: targetBankId,
    targetBankName: targetBank ? targetBank.name : '',
    bank: Object.assign({}, parsed.bank, {
      name: targetBank ? targetBank.name : parsed.bank.name
    }),
    questions: parsed.questions.map(function (question, index) {
      return Object.assign({}, question, {
        id: question.id || storage.createId('draft_question'),
        sort: index
      })
    }),
    createdAt: Date.now()
  }
}

Page({
  data: {
    banks: [],
    bankOptions: [],
    selectedBankId: '',
    selectedBankName: '',
    suggestedBankName: '',
    showBankPicker: false,
    importText: '',
    importing: false
  },

  onShow() {
    storage.initStorage()
    this.loadBanks()
  },

  loadBanks() {
    const banks = storage.getBanks()
    const settings = storage.getSettings()
    const selectedBankId = settings.uploadBankId || this.data.selectedBankId || ''
    const selectedBank = banks.find(function (bank) {
      return bank.id === selectedBankId
    })

    this.setData({
      banks: banks,
      bankOptions: banks.map(function (bank) {
        return {
          name: bank.name + '（' + (bank.questionCount || 0) + '题）',
          value: bank.id
        }
      }),
      selectedBankId: selectedBank ? selectedBank.id : '',
      selectedBankName: selectedBank ? selectedBank.name : ''
    })
  },

  openBankPicker() {
    if (!this.data.banks.length) {
      wx.showToast({
        title: '还没有题库，草稿确认时会自动创建',
        icon: 'none'
      })
      return
    }

    this.setData({
      showBankPicker: true
    })
  },

  closeBankPicker() {
    this.setData({
      showBankPicker: false
    })
  },

  onSelectBank(event) {
    const bankId = event.detail.value
    const bank = storage.getBankById(bankId)

    storage.saveSettings({
      uploadBankId: bankId
    })

    this.setData({
      selectedBankId: bankId,
      selectedBankName: bank ? bank.name : '',
      showBankPicker: false
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
      return
    }

    wx.switchTab({
      url: '/pages/home/index'
    })
  },

  onTextInput(event) {
    this.setData({
      importText: event.detail.value
    })
  },

  fillSample() {
    this.setData({
      importText: SAMPLE_TEXT,
      suggestedBankName: '模板示例题库'
    })
  },

  clearText() {
    this.setData({
      importText: '',
      suggestedBankName: ''
    })
  },

  chooseImportDocument() {
    const page = this

    if (this.data.importing) {
      return
    }

    this.setData({
      importing: true
    })

    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['docx', 'txt', 'md', 'pdf'],
      success: function (res) {
        const file = res.tempFiles[0]
        importService.readTextFromFile(file).then(function (text) {
          page.setData({
            importText: text,
            importing: false,
            suggestedBankName: stripExt(file.name || file.path)
          }, function () {
            page.createDraftFromText()
          })
        }).catch(function (error) {
          page.setData({
            importing: false
          })
          wx.showModal({
            title: '导入失败',
            content: error.message || '暂时无法解析该文件，请确认文档内容可以正常复制出文字。',
            showCancel: false
          })
        })
      },
      fail: function (error) {
        page.setData({
          importing: false
        })
        if (String(error.errMsg || '').indexOf('cancel') === -1) {
          wx.showToast({
            title: '文件选择失败',
            icon: 'none'
          })
        }
      }
    })
  },

  onToggleAi() {
    wx.showToast({
      title: '当前先使用本地模板导入',
      icon: 'none'
    })
  },

  downloadWordTemplate() {
    this.fillSample()
    wx.showToast({
      title: '已填入模板示例',
      icon: 'none'
    })
  },

  downloadExcelTemplate() {
    wx.showToast({
      title: '当前版本先支持 Word、TXT、PDF 文本导入',
      icon: 'none'
    })
  },

  downloadTxtTemplate() {
    this.fillSample()
    wx.showToast({
      title: '已填入文本模板示例',
      icon: 'none'
    })
  },

  importPdfDocument() {
    this.chooseImportDocument()
  },

  createDraftFromText() {
    const text = String(this.data.importText || '').trim()

    if (!text) {
      wx.showToast({
        title: '请先导入或粘贴题目内容',
        icon: 'none'
      })
      return
    }

    const parsed = questionUtil.parseQuestionText(text, {
      bankName: this.data.selectedBankName || this.data.suggestedBankName || '导入题库'
    })
    const questions = parsed.questions

    if (!questions.length) {
      wx.showModal({
        title: '暂时没识别出标准题目',
        content: '这份文档暂时没法直接生成题库草稿。你可以先检查是否有题型标题、题号、答案，或者把一小段题目发我，我继续把解析规则补上。',
        showCancel: false
      })
      return
    }

    storage.saveImportDraft(buildDraftPayload(this, parsed))
    wx.navigateTo({
      url: '/pages/import-draft/index'
    })
  }
})
