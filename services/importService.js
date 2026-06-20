const bankService = require('./bankService')

const SUPPORTED_EXTS = ['txt', 'md', 'docx', 'pdf']

function getFileExt(fileName) {
  const parts = String(fileName || '').split('.')
  return parts.length > 1 ? parts.pop().toLowerCase() : ''
}

function stripExt(fileName) {
  return String(fileName || '导入题库').replace(/\.[^.]+$/, '')
}

function readFile(filePath, encoding) {
  return new Promise(function (resolve, reject) {
    wx.getFileSystemManager().readFile({
      filePath: filePath,
      encoding: encoding,
      success: function (res) {
        resolve(res.data)
      },
      fail: reject
    })
  })
}

function unzipFile(zipFilePath, targetPath) {
  return new Promise(function (resolve, reject) {
    wx.getFileSystemManager().unzip({
      zipFilePath: zipFilePath,
      targetPath: targetPath,
      success: resolve,
      fail: reject
    })
  })
}

function arrayBufferToLatin1(buffer) {
  const bytes = new Uint8Array(buffer)
  let text = ''
  const chunkSize = 8192

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    text += String.fromCharCode.apply(null, chunk)
  }

  return text
}

function decodeXml(text) {
  return String(text || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

function normalizeText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+$/gm, '')
    .trim()
}

function normalizeImportLine(line) {
  return String(line || '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .trim()
}

function extractDocxText(documentXml) {
  const paragraphs = []
  const paragraphReg = /<w:p[\s\S]*?<\/w:p>/g
  let paragraphMatch

  while ((paragraphMatch = paragraphReg.exec(documentXml))) {
    const paragraphXml = paragraphMatch[0]
    const textParts = []
    const textReg = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g
    let textMatch

    while ((textMatch = textReg.exec(paragraphXml))) {
      textParts.push(decodeXml(textMatch[1]))
    }

    if (textParts.length) {
      paragraphs.push(textParts.join(''))
    }
  }

  return normalizeText(paragraphs.join('\n'))
}

function extractPdfText(pdfText) {
  const fragments = []
  const literalReg = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g
  const arrayReg = /\[(.*?)\]\s*TJ/g
  let match

  while ((match = literalReg.exec(pdfText))) {
    fragments.push(unescapePdfString(match[1]))
  }

  while ((match = arrayReg.exec(pdfText))) {
    const segment = match[1]
    const stringReg = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g
    let stringMatch
    const line = []

    while ((stringMatch = stringReg.exec(segment))) {
      line.push(unescapePdfString(stringMatch[1]))
    }

    if (line.length) {
      fragments.push(line.join(''))
    }
  }

  return normalizeText(fragments.join('\n'))
}

function unescapePdfString(value) {
  return String(value || '')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
}

function isQuestionStart(line) {
  return /^(\d+[\.\、\)]|[Qq]\d+[:：\.\、])\s*/.test(line)
}

function cleanQuestionLine(line) {
  return line
    .replace(/^(\d+[\.\、\)]|[Qq]\d+[:：\.\、])\s*/, '')
    .replace(/^题目[:：]\s*/, '')
    .trim()
}

function parseOption(line) {
  const match = line.match(/^([A-Da-d])[\.\、\)]\s*(.+)$/)
  if (!match) {
    return null
  }
  return match[1].toUpperCase() + '. ' + match[2].trim()
}

function parseValueLine(line, labels) {
  const labelText = labels.join('|')
  const reg = new RegExp('^(' + labelText + ')\\s*[:：]\\s*(.*)$', 'i')
  const match = line.match(reg)
  return match ? match[2].trim() : null
}

function parseKeywords(value) {
  return String(value || '')
    .split(/[,，、;；\s]+/)
    .map(function (item) {
      return item.trim()
    })
    .filter(Boolean)
}

function parseAnswer(value, type) {
  const answer = String(value || '').trim()
  if (type === 'single') {
    return answer.charAt(0).toUpperCase()
  }

  if (answer.indexOf('|') > -1 || answer.indexOf('；') > -1 || answer.indexOf(';') > -1) {
    return answer.split(/[|;；]/).map(function (item) {
      return item.trim()
    }).filter(Boolean)
  }

  return answer
}

function inferType(block) {
  if (block.options.length) {
    return 'single'
  }

  if (block.keywords.length || !block.answer) {
    return 'essay'
  }

  if (/_{2,}|（\s*）|\(\s*\)|填空/.test(block.question)) {
    return 'fill'
  }

  return 'fill'
}

function buildQuestion(block, index) {
  const type = inferType(block)
  const answer = parseAnswer(block.answer, type)

  return {
    id: 'q' + (index + 1),
    type: type,
    question: block.question,
    options: block.options,
    answer: type === 'essay' ? (block.answer || '') : answer,
    keywords: block.keywords,
    aiEnable: false,
    analysis: block.analysis || ''
  }
}

function parseQuestionBank(text, fallbackName) {
  const lines = normalizeText(text)
    .split('\n')
    .map(function (line) {
      return {
        raw: line.trim(),
        text: normalizeImportLine(line)
      }
    })
    .filter(function (line) {
      return line.text
    })

  let bankName = fallbackName || '导入题库'
  const blocks = []
  let current = null

  lines.forEach(function (lineInfo) {
    const line = lineInfo.text
    const rawLine = lineInfo.raw
    const title = parseValueLine(line, ['题库', '题库名称', 'bank', 'name'])
    if (title) {
      bankName = title
      return
    }

    if (/^#{1,3}\s+(?!\d+[\.\、\)]|[Qq]\d+)/.test(rawLine) && !current && blocks.length === 0) {
      bankName = rawLine.replace(/^#{1,3}\s+/, '').trim()
      return
    }

    if (isQuestionStart(line)) {
      if (current && current.question) {
        blocks.push(current)
      }
      current = {
        question: cleanQuestionLine(line),
        options: [],
        answer: '',
        keywords: [],
        analysis: ''
      }
      return
    }

    if (!current) {
      return
    }

    const option = parseOption(line)
    if (option) {
      current.options.push(option)
      return
    }

    const answer = parseValueLine(line, ['答案', 'answer'])
    if (answer !== null) {
      current.answer = answer
      return
    }

    const keywords = parseValueLine(line, ['关键词', 'keywords', 'keyword'])
    if (keywords !== null) {
      current.keywords = parseKeywords(keywords)
      return
    }

    const analysis = parseValueLine(line, ['解析', 'analysis'])
    if (analysis !== null) {
      current.analysis = analysis
      return
    }

    current.question += '\n' + line
  })

  if (current && current.question) {
    blocks.push(current)
  }

  const questions = blocks.map(buildQuestion).filter(function (question) {
    if (question.type === 'single') {
      return question.question && question.options.length >= 2 && question.answer
    }
    if (question.type === 'essay') {
      return question.question && (question.keywords.length || question.answer === '')
    }
    return question.question && question.answer
  })

  return {
    id: 'bank-import-' + Date.now(),
    name: bankName,
    questions: questions
  }
}

function saveImportedBank(bank) {
  const now = Date.now()
  const enriched = Object.assign({}, bank, {
    id: 'bank-import-' + now,
    createdAt: now,
    updatedAt: now,
    questionCount: (bank.questions || []).length
  })
  return bankService.addBank(enriched)
}

function chooseImportFile() {
  return new Promise(function (resolve, reject) {
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: SUPPORTED_EXTS,
      success: function (res) {
        resolve(res.tempFiles[0])
      },
      fail: function (error) {
        if (error && String(error.errMsg || '').indexOf('cancel') > -1) {
          error.cancelled = true
        }
        reject(error)
      }
    })
  })
}

function readTextFromFile(file) {
  const ext = getFileExt(file.name || file.path)

  if (ext === 'txt' || ext === 'md') {
    return readFile(file.path, 'utf8')
  }

  if (ext === 'docx') {
    const targetPath = wx.env.USER_DATA_PATH + '/docx-import-' + Date.now()
    return unzipFile(file.path, targetPath).then(function () {
      return readFile(targetPath + '/word/document.xml', 'utf8')
    }).then(extractDocxText)
  }

  if (ext === 'pdf') {
    return readFile(file.path).then(function (buffer) {
      return extractPdfText(arrayBufferToLatin1(buffer))
    })
  }

  return Promise.reject(new Error('暂不支持 .' + ext + ' 文件'))
}

function importBankFromFile() {
  return chooseImportFile().then(function (file) {
    const fallbackName = stripExt(file.name)

    return readTextFromFile(file).then(function (text) {
      const bank = parseQuestionBank(text, fallbackName)

      if (!bank.questions.length) {
        throw new Error('未识别到题目，请检查文件格式。')
      }

      const newBank = saveImportedBank(bank)
      return {
        bank: newBank,
        banks: bankService.getBanks()
      }
    })
  })
}

module.exports = {
  importBankFromFile: importBankFromFile,
  parseQuestionBank: parseQuestionBank,
  readTextFromFile: readTextFromFile
}
