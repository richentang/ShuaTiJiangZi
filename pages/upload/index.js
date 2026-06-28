const storage = require('../../utils/storage')
const questionUtil = require('../../utils/question')
const importService = require('../../services/importService')

const SAMPLE_TEXT = [
  '选择题',
  '1. JavaScript 中声明常量使用哪一个关键字？',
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
  '简答题',
  '1. 简述微信小程序页面由哪些文件组成。',
  '答案：一个页面通常由 WXML、WXSS、JS、JSON 四类文件组成，分别负责结构、样式、逻辑和页面配置。'
].join('\n')

const TEMPLATE_MAP = {
  word: {
    assetPath: '/assets/templates/word-template.docx',
    cloudPath: 'templates/word-template.docx',
    cloudFileID: 'cloud://shuatijiang-d5g3g0jyd592a4d6d.7368-shuatijiang-d5g3g0jyd592a4d6d-1445480169/templates/word-template.docx',
    fileName: 'Word导入模板.docx',
    fileType: 'docx',
    successText: 'Word 模板已准备好'
  },
  excel: {
    assetPath: '/assets/templates/excel-template.xlsx',
    cloudPath: 'templates/excel-template.xlsx',
    cloudFileID: 'cloud://shuatijiang-d5g3g0jyd592a4d6d.7368-shuatijiang-d5g3g0jyd592a4d6d-1445480169/templates/excel-template.xlsx',
    fileName: 'Excel导入模板.xlsx',
    fileType: 'xlsx',
    successText: 'Excel 模板已准备好'
  },
  txt: {
    assetPath: '/assets/templates/txt-template.txt',
    cloudPath: 'templates/txt-template.txt',
    cloudFileID: 'cloud://shuatijiang-d5g3g0jyd592a4d6d.7368-shuatijiang-d5g3g0jyd592a4d6d-1445480169/templates/txt-template.txt',
    fileName: 'TXT导入模板.txt',
    fileType: 'txt',
    successText: 'TXT 模板已准备好'
  },
  pdf: {
    assetPath: '/assets/templates/pdf-template.pdf',
    cloudPath: 'templates/pdf-template.pdf',
    cloudFileID: 'cloud://shuatijiang-d5g3g0jyd592a4d6d.7368-shuatijiang-d5g3g0jyd592a4d6d-1445480169/templates/pdf-template.pdf',
    fileName: 'PDF导入模板.pdf',
    fileType: 'pdf',
    successText: 'PDF 模板已准备好'
  }
}

function stripExt(fileName) {
  return String(fileName || '导入题库').replace(/\.[^.]+$/, '')
}

function buildDraftPayload(page, parsed) {
  const settings = storage.getSettings()
  const targetBankId = settings.uploadBankId || ''
  const targetBank = targetBankId ? storage.getBankById(targetBankId) : null

  return {
    id: storage.createId('draft'),
    sourceText: page.data.importText,
    targetBankId: targetBank ? targetBank.id : '',
    targetBankName: targetBank ? targetBank.name : '',
    bank: Object.assign({}, parsed.bank, {
      name: targetBank ? targetBank.name : (page.data.suggestedBankName || parsed.bank.name),
      description: targetBank ? (targetBank.description || '') : (parsed.bank.description || '')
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

function getReadableAssetPaths(assetPath) {
  const normalizedPath = String(assetPath || '').replace(/^\/+/, '')
  return [
    `/${normalizedPath}`,
    normalizedPath
  ]
}

function readPackagedFile(template, encoding) {
  return new Promise(function (resolve, reject) {
    const fs = wx.getFileSystemManager()
    const assetPaths = getReadableAssetPaths(template.assetPath)
    let index = 0

    function tryRead() {
      fs.readFile({
        filePath: assetPaths[index],
        encoding,
        success: function (readRes) {
          resolve(readRes.data)
        },
        fail: function (error) {
          index += 1
          if (index < assetPaths.length) {
            tryRead()
            return
          }
          reject(error)
        }
      })
    }

    tryRead()
  })
}

function decodeTextBuffer(buffer) {
  const utf8Text = decodeURIComponent(escape(String.fromCharCode.apply(null, new Uint8Array(buffer))))
  if (utf8Text.indexOf('锟') > -1 || /[閿熸枻鎷穄]{2,}/.test(utf8Text)) {
    throw new Error('TXT template is not UTF-8')
  }
  return utf8Text
}

function readTextFile(filePath) {
  return new Promise(function (resolve, reject) {
    wx.getFileSystemManager().readFile({
      filePath,
      success: function (res) {
        try {
          resolve(decodeTextBuffer(res.data))
        } catch (error) {
          reject(error)
        }
      },
      fail: reject
    })
  })
}

function ensureTemplateFile(template) {
  return readPackagedFile(template).then(function (data) {
    return new Promise(function (resolve, reject) {
      const fs = wx.getFileSystemManager()
      const targetPath = `${wx.env.USER_DATA_PATH}/${template.fileName}`

      fs.writeFile({
        filePath: targetPath,
        data,
        success: function () {
          resolve(targetPath)
        },
        fail: reject
      })
    })
  })
}

function downloadCloudTemplate(template) {
  return new Promise(function (resolve, reject) {
    if (!wx.cloud || !template.cloudFileID) {
      reject(new Error('cloud unavailable'))
      return
    }

    wx.cloud.downloadFile({
      fileID: template.cloudFileID,
      success: function (res) {
        resolve(res.tempFilePath)
      },
      fail: reject
    })
  })
}

function saveOrOpenTemplate(template) {
  return downloadCloudTemplate(template).catch(function () {
    return ensureTemplateFile(template)
  }).then(function (filePath) {
    return new Promise(function (resolve, reject) {
      if (typeof wx.saveFileToDisk === 'function') {
        wx.saveFileToDisk({
          filePath,
          success: function () {
            resolve({
              mode: 'saved'
            })
          },
          fail: function () {
            wx.openDocument({
              filePath,
              fileType: template.fileType,
              showMenu: true,
              success: function () {
                resolve({
                  mode: 'opened'
                })
              },
              fail: reject
            })
          }
        })
        return
      }

      wx.openDocument({
        filePath,
        fileType: template.fileType,
        showMenu: true,
        success: function () {
          resolve({
            mode: 'opened'
          })
        },
        fail: reject
      })
    })
  })
}

Page({
  data: {
    suggestedBankName: '',
    importText: '',
    importing: false
  },

  onShow() {
    storage.initStorage()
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
    storage.saveSettings({
      uploadBankId: ''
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
      extension: ['docx', 'txt', 'md', 'pdf', 'xlsx'],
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
      title: '当前优先使用模板导入',
      icon: 'none'
    })
  },

  showAiComingSoon() {
    wx.showToast({
      title: '此功能敬请期待',
      icon: 'none'
    })
  },

  downloadTemplate(type) {
    const template = TEMPLATE_MAP[type]
    if (!template) {
      wx.showToast({
        title: '模板不存在',
        icon: 'none'
      })
      return
    }

    if (type === 'txt') {
      wx.showLoading({
        title: '准备模板中'
      })

      downloadCloudTemplate(template).then(function (filePath) {
        return readTextFile(filePath)
      }).catch(function () {
        return readPackagedFile(template, 'utf8')
      }).then((text) => {
        wx.hideLoading()
        this.setData({
          importText: text,
          suggestedBankName: 'TXT导入模板'
        })
        wx.setClipboardData({
          data: text,
          success: function () {
            wx.showToast({
              title: 'TXT 模板已复制',
              icon: 'none'
            })
          }
        })
      }).catch(function () {
        wx.hideLoading()
        wx.showModal({
          title: '模板读取失败',
          content: '暂时无法读取 TXT 模板文件，请重新编译小程序后再试。',
          showCancel: false
        })
      })
      return
    }

    wx.showLoading({
      title: '准备模板中'
    })

    saveOrOpenTemplate(template).then(function (result) {
      wx.hideLoading()
      wx.showToast({
        title: result.mode === 'saved' ? '模板已下载' : template.successText,
        icon: 'none'
      })
    }).catch(function () {
      wx.hideLoading()
      wx.showModal({
        title: '模板下载失败',
        content: '暂时无法打开模板文件，请检查当前微信基础库是否支持文档打开能力。',
        showCancel: false
      })
    })
  },

  downloadWordTemplate() {
    this.downloadTemplate('word')
  },

  downloadExcelTemplate() {
    this.downloadTemplate('excel')
  },

  downloadTxtTemplate() {
    wx.showModal({
      title: 'TXT 导入模板',
      content: '和 Word 模板规则一致即可。',
      showCancel: false
    })
  },

  downloadPdfTemplate() {
    this.downloadTemplate('pdf')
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
      bankName: this.data.suggestedBankName || '导入题库'
    })
    const questions = parsed.questions

    if (!questions.length) {
      wx.showModal({
        title: '暂时没识别出标准题目',
        content: '这份文档暂时没法直接生成题库草稿。你可以先检查是否有题型标题、题号、答案，或者把一小段题目发我，我继续把解析规则补齐。',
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
