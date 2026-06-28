const bankService = require('./bankService')
const pako = require('./pako')

const SUPPORTED_EXTS = ['txt', 'md', 'docx', 'pdf', 'xlsx']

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

function normalizeImportedQuestionText(text) {
  return normalizeText(stripXmlResidue(String(text || '')))
    .replace(/[（(]\s*[)）]/g, '____')
    .replace(/([。！？；;])(?=\d+[\.．、:：)）]\s*)/g, '$1\n')
    .replace(/([。！？；;])(?=[A-H][\.．、)）]\s*)/g, '$1\n')
    .replace(/(答案\s*[:：]\s*[A-H对错正确错误]+)\s*(?=\d+[\.．、:：)）]\s*)/g, '$1\n')
    .replace(/(答案\s*[:：]\s*.+?)\s*(?=解析\s*[:：])/g, '$1\n')
    .replace(/(解析\s*[:：]\s*.+?)\s*(?=\d+[\.．、:：)）]\s*)/g, '$1\n')
    .replace(/\n{3,}/g, '\n\n')
}

function stripXmlResidue(text) {
  return String(text || '')
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<\/?(?:w|wp|wps|w14|w15|w16|r|a|v|o|mc):[^>]+>/g, '')
}

function getReadableTextRatio(text) {
  const compact = String(text || '').replace(/\s+/g, '')
  if (!compact) {
    return 0
  }

  const readable = compact.match(/[\u4e00-\u9fa5A-Za-z0-9，。！？；：、“”‘’（）()《》,.!?;:'"\-_]/g) || []
  return readable.length / compact.length
}

function getXmlResidueScore(text) {
  const source = String(text || '')
  const matches = source.match(/<\/?(?:w|wp|wps|w14|w15|w16|r|a|v|o|mc):[^>]+>|&lt;\/?(?:w|wp|wps|w14|w15|w16|r|a|v|o|mc):/g) || []
  return matches.length
}

function detectTextQuality(text, sourceType) {
  const normalized = normalizeText(text)
  const compactLength = normalized.replace(/\s+/g, '').length
  const xmlScore = getXmlResidueScore(normalized)
  const readableRatio = getReadableTextRatio(normalized)
  const hasQuestionSignals = /(?:\d+[.．、)]|[A-H][.．、)]|答案|解析|选择题|判断题|填空题|简答题)/.test(normalized)
  const shouldRequireQuestionSignals = sourceType === 'docx' || sourceType === 'pdf'
  const status = (
    compactLength < 12 ||
    xmlScore > 0 ||
    readableRatio < 0.45 ||
    (shouldRequireQuestionSignals && compactLength > 80 && !hasQuestionSignals)
  ) ? 'poor' : 'good'

  return {
    status: status,
    compactLength: compactLength,
    xmlScore: xmlScore,
    readableRatio: readableRatio,
    hasQuestionSignals: hasQuestionSignals
  }
}

function assertReadableExtractedText(text, sourceType) {
  const quality = detectTextQuality(text, sourceType)

  if (quality.status === 'good') {
    return text
  }

  if (sourceType === 'docx') {
    throw new Error('Word 文档文字提取异常，请将正文复制为纯文本/Markdown 后重试，或另存为更干净的 docx。')
  }

  if (sourceType === 'pdf') {
    throw new Error('PDF 文字提取质量较低。当前版本暂未接入 OCR，请使用文字版 PDF，或复制正文文本后再导入。')
  }

  throw new Error('文档文字提取质量较低，请检查文件内容后重试。')
}

function extractDocxText(documentXml) {
  const paragraphs = []
  const paragraphReg = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g
  let paragraphMatch

  while ((paragraphMatch = paragraphReg.exec(documentXml))) {
    const paragraphXml = paragraphMatch[0]
    const textParts = []
    const tokenReg = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>|<w:cr\s*\/>/g
    let tokenMatch

    while ((tokenMatch = tokenReg.exec(paragraphXml))) {
      if (tokenMatch[1] !== undefined) {
        textParts.push(decodeXml(tokenMatch[1]))
      } else if (/^<w:tab/.test(tokenMatch[0])) {
        textParts.push(' ')
      } else {
        textParts.push('\n')
      }
    }

    if (textParts.length) {
      paragraphs.push(textParts.join(''))
    }
  }

  return normalizeImportedQuestionText(paragraphs.join('\n'))
}

function extractPdfText(pdfText) {
  const fragments = []
  const literalReg = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g
  const hexReg = /<([0-9A-Fa-f\s]+)>\s*Tj/g
  const arrayReg = /\[(.*?)\]\s*TJ/g
  let match

  while ((match = literalReg.exec(pdfText))) {
    fragments.push(unescapePdfString(match[1]))
  }

  while ((match = hexReg.exec(pdfText))) {
    fragments.push(decodePdfHexString(match[1]))
  }

  while ((match = arrayReg.exec(pdfText))) {
    const segment = match[1]
    const stringReg = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g
    const hexStringReg = /<([0-9A-Fa-f\s]+)>/g
    let stringMatch
    const line = []

    while ((stringMatch = stringReg.exec(segment))) {
      line.push(unescapePdfString(stringMatch[1]))
    }

    while ((stringMatch = hexStringReg.exec(segment))) {
      line.push(decodePdfHexString(stringMatch[1]))
    }

    if (line.length) {
      fragments.push(line.join(''))
    }
  }

  return normalizePdfText(fragments.join('\n'))
}

function bytesToLatin1(bytes) {
  let text = ''
  const chunkSize = 8192

  for (let i = 0; i < bytes.length; i += chunkSize) {
    text += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize))
  }

  return text
}

function bytesToUtf8(bytes) {
  if (typeof TextDecoder === 'function') {
    try {
      return new TextDecoder('utf-8').decode(bytes)
    } catch (error) {
      // ignore and fallback below
    }
  }

  let encoded = ''
  const chunkSize = 2048

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    for (let j = 0; j < chunk.length; j += 1) {
      encoded += '%' + chunk[j].toString(16).padStart(2, '0')
    }
  }

  try {
    return decodeURIComponent(encoded)
  } catch (error) {
    return bytesToLatin1(bytes)
  }
}

function readUInt16LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readUInt32LE(bytes, offset) {
  return (
    bytes[offset] |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    (bytes[offset + 3] << 24)
  ) >>> 0
}

function normalizeZipEntryName(name) {
  return String(name || '').replace(/^\/+/, '')
}

function findZipEndRecord(bytes) {
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i
    }
  }

  return -1
}

function extractZipEntries(buffer) {
  const bytes = new Uint8Array(buffer)
  const eocdOffset = findZipEndRecord(bytes)

  if (eocdOffset === -1) {
    throw new Error('文件压缩结构无法识别')
  }

  const centralDirectorySize = readUInt32LE(bytes, eocdOffset + 12)
  const centralDirectoryOffset = readUInt32LE(bytes, eocdOffset + 16)
  const entries = {}
  let cursor = centralDirectoryOffset
  const end = centralDirectoryOffset + centralDirectorySize

  while (cursor + 46 <= end && cursor + 46 <= bytes.length) {
    if (
      bytes[cursor] !== 0x50 ||
      bytes[cursor + 1] !== 0x4b ||
      bytes[cursor + 2] !== 0x01 ||
      bytes[cursor + 3] !== 0x02
    ) {
      break
    }

    const compressionMethod = readUInt16LE(bytes, cursor + 10)
    const compressedSize = readUInt32LE(bytes, cursor + 20)
    const fileNameLength = readUInt16LE(bytes, cursor + 28)
    const extraLength = readUInt16LE(bytes, cursor + 30)
    const commentLength = readUInt16LE(bytes, cursor + 32)
    const localHeaderOffset = readUInt32LE(bytes, cursor + 42)
    const fileNameBytes = bytes.slice(cursor + 46, cursor + 46 + fileNameLength)
    const fileName = normalizeZipEntryName(bytesToUtf8(fileNameBytes))
    const localNameLength = readUInt16LE(bytes, localHeaderOffset + 26)
    const localExtraLength = readUInt16LE(bytes, localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength
    const compressedData = bytes.slice(dataStart, dataStart + compressedSize)
    let fileBytes

    if (compressionMethod === 0) {
      fileBytes = compressedData
    } else if (compressionMethod === 8) {
      fileBytes = pako.inflateRaw(compressedData)
    } else {
      fileBytes = null
    }

    if (fileBytes) {
      entries[fileName] = fileBytes
    }

    cursor += 46 + fileNameLength + extraLength + commentLength
  }

  return entries
}

function readZipTextEntry(entries, candidates) {
  for (let i = 0; i < candidates.length; i += 1) {
    const target = normalizeZipEntryName(candidates[i])
    if (entries[target]) {
      return bytesToUtf8(entries[target])
    }
  }

  return ''
}

function parsePdfObjects(pdfText) {
  const objects = {}
  const objectReg = /(\d+)\s+0\s+obj\s*([\s\S]*?)\s*endobj/g
  let match

  while ((match = objectReg.exec(pdfText))) {
    objects[match[1]] = match[2]
  }

  return objects
}

function extractPdfStream(objectText) {
  const match = String(objectText || '').match(/stream\r?\n?([\s\S]*?)\r?\n?endstream/)
  return match ? match[1] : ''
}

function inflatePdfStream(streamText) {
  const bytes = new Uint8Array(streamText.length)

  for (let i = 0; i < streamText.length; i += 1) {
    bytes[i] = streamText.charCodeAt(i) & 0xff
  }

  return bytesToLatin1(pako.inflate(bytes))
}

function getPdfStreamText(objectText) {
  const stream = extractPdfStream(objectText)
  if (!stream) {
    return ''
  }

  if (/\/FlateDecode/.test(objectText)) {
    try {
      return inflatePdfStream(stream)
    } catch (error) {
      return ''
    }
  }

  return stream
}

function parseUnicodeMap(cmapText) {
  const map = {}
  const charReg = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
  let match

  while ((match = charReg.exec(String(cmapText || '')))) {
    map[match[1].toUpperCase()] = hexToUnicodeText(match[2])
  }

  return map
}

function buildPdfFontMaps(objects) {
  const maps = {}

  Object.keys(objects).forEach(function (objectId) {
    const objectText = objects[objectId]
    const fontNameMatch = objectText.match(/\/BaseFont\/([^/\s]+)/)
    const toUnicodeMatch = objectText.match(/\/ToUnicode\s+(\d+)\s+0\s+R/)

    if (!fontNameMatch || !toUnicodeMatch || !objects[toUnicodeMatch[1]]) {
      return
    }

    const fontName = fontNameMatch[1]
    const cmapText = getPdfStreamText(objects[toUnicodeMatch[1]])
    const map = parseUnicodeMap(cmapText)
    maps[fontName] = map
    maps[fontName.split('+')[0]] = map
  })

  return maps
}

function hexToUnicodeText(hexText) {
  const hex = String(hexText || '').replace(/\s+/g, '')
  let text = ''

  for (let i = 0; i + 3 < hex.length; i += 4) {
    const code = parseInt(hex.slice(i, i + 4), 16)
    if (!Number.isNaN(code)) {
      text += String.fromCharCode(code)
    }
  }

  return text
}

function decodePdfHexWithMap(hexText, fontMap) {
  const hex = String(hexText || '').replace(/\s+/g, '').toUpperCase()
  let text = ''

  for (let i = 0; i + 3 < hex.length; i += 4) {
    const key = hex.slice(i, i + 4)
    text += fontMap && fontMap[key] !== undefined
      ? fontMap[key]
      : hexToUnicodeText(key)
  }

  return text
}

function decodePdfToken(token, fontMap) {
  const text = String(token || '')
  const hexMatch = text.match(/^<([0-9A-Fa-f\s]+)>$/)
  if (hexMatch) {
    return decodePdfHexWithMap(hexMatch[1], fontMap)
  }

  const literalMatch = text.match(/^\(([\s\S]*)\)$/)
  if (literalMatch) {
    return unescapePdfString(literalMatch[1])
  }

  return ''
}

function extractPdfTextFromContent(contentText, fontMaps) {
  const fragments = []
  const tokenReg = /\/([A-Za-z0-9]+)\s+\d+(?:\.\d+)?\s+Tf|\((?:[^()\\]|\\.)*\)|<([0-9A-Fa-f\s]+)>|\[(?:[^\[\]]|\((?:[^()\\]|\\.)*\)|<[^>]+>)*\]\s*TJ|Tj/g
  let currentFontMap = null
  let pendingText = ''
  let match

  while ((match = tokenReg.exec(contentText))) {
    const token = match[0]
    const fontMatch = token.match(/^\/([A-Za-z0-9]+)\s+/)

    if (fontMatch) {
      currentFontMap = fontMaps[fontMatch[1]] || currentFontMap
      continue
    }

    if (token === 'Tj') {
      if (pendingText) {
        fragments.push(pendingText)
        pendingText = ''
      }
      continue
    }

    if (/\]\s*TJ$/.test(token)) {
      const segment = token.replace(/\]\s*TJ$/, '').replace(/^\[/, '')
      const parts = []
      const itemReg = /\((?:[^()\\]|\\.)*\)|<([0-9A-Fa-f\s]+)>/g
      let itemMatch

      while ((itemMatch = itemReg.exec(segment))) {
        parts.push(decodePdfToken(itemMatch[0], currentFontMap))
      }

      if (parts.length) {
        fragments.push(parts.join(''))
      }
      continue
    }

    pendingText = decodePdfToken(token, currentFontMap)
  }

  return fragments.join('\n')
}

function extractMappedPdfText(pdfText) {
  const objects = parsePdfObjects(pdfText)
  const fontMaps = buildPdfFontMaps(objects)
  const fragments = []

  Object.keys(objects).forEach(function (objectId) {
    const objectText = objects[objectId]
    if (objectText.indexOf('stream') === -1) {
      return
    }

    const contentText = getPdfStreamText(objectText)
    if (contentText && (contentText.indexOf('Tj') > -1 || contentText.indexOf('TJ') > -1)) {
      fragments.push(extractPdfTextFromContent(contentText, fontMaps))
    }
  })

  return normalizePdfText(fragments.join('\n'))
}

function decodePdfHexString(hexText) {
  return hexToUnicodeText(hexText)
}

function normalizePdfText(text) {
  return normalizeImportedQuestionText(repairPdfQuestionText(normalizeText(text)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')))
}

function shouldMergePdfLine(previous, current) {
  if (!previous || !current) {
    return false
  }

  if (/^(一|二|三|四|五|六|七|八|九|十)、/.test(previous) || /题[:：]?$/.test(previous)) {
    return false
  }

  if (/^(?:\d+|[A-Ha-h])\s*[.．、]/.test(current) || /^答案[:：]?/.test(current) || /^解析[:：]?/.test(current)) {
    return false
  }

  if (/^(?:\d+|[A-Ha-h])\s*[.．、]$/.test(previous) || /^答案[:：]?$/.test(previous) || /^解析[:：]?$/.test(previous)) {
    return true
  }

  if (/[,，、（(]$/.test(previous) || /^[,，、）)]/.test(current)) {
    return true
  }

  if (!/[。！？!?；;：:]$/.test(previous) && !/^(?:一|二|三|四|五|六|七|八|九|十)、/.test(current)) {
    return true
  }

  return false
}

function repairPdfQuestionText(text) {
  const sourceLines = normalizeText(text).split('\n')
  const lines = []

  sourceLines.forEach(function (rawLine) {
    const line = rawLine.trim()
    if (!line) {
      return
    }

    const previous = lines[lines.length - 1]
    if (shouldMergePdfLine(previous, line)) {
      const joiner = /^[,，、）)]/.test(line) || /[(（]$/.test(previous) ? '' : ''
      lines[lines.length - 1] = previous + joiner + line
      return
    }

    lines.push(line)
  })

  return lines.join('\n')
    .replace(/(答案[:：]?\s*[A-H正确错误对错])(?=(?:\d+)[\.．、])/g, '$1\n')
}

function getColumnName(cellRef) {
  const match = String(cellRef || '').match(/^([A-Z]+)/i)
  return match ? match[1].toUpperCase() : ''
}

function columnNameToIndex(columnName) {
  let index = 0
  const text = String(columnName || '').toUpperCase()

  for (let i = 0; i < text.length; i += 1) {
    index = index * 26 + text.charCodeAt(i) - 64
  }

  return index - 1
}

function stripXmlTags(text) {
  return decodeXml(String(text || '').replace(/<[^>]+>/g, ''))
}

function extractSharedStrings(sharedStringsXml) {
  const values = []
  const itemReg = /<si[\s\S]*?<\/si>/g
  let itemMatch

  while ((itemMatch = itemReg.exec(sharedStringsXml))) {
    const itemXml = itemMatch[0]
    const textParts = []
    const textReg = /<t[^>]*>([\s\S]*?)<\/t>/g
    let textMatch

    while ((textMatch = textReg.exec(itemXml))) {
      textParts.push(decodeXml(textMatch[1]))
    }

    values.push(textParts.length ? textParts.join('') : stripXmlTags(itemXml))
  }

  return values
}

function extractCellText(cellXml, sharedStrings) {
  const typeMatch = cellXml.match(/\st="([^"]+)"/)
  const cellType = typeMatch ? typeMatch[1] : ''
  const valueMatch = cellXml.match(/<v[^>]*>([\s\S]*?)<\/v>/)

  if (cellType === 'inlineStr') {
    const inlineMatch = cellXml.match(/<is[\s\S]*?<\/is>/)
    return inlineMatch ? stripXmlTags(inlineMatch[0]) : ''
  }

  if (!valueMatch) {
    return ''
  }

  const value = decodeXml(valueMatch[1])
  if (cellType === 's') {
    return sharedStrings[Number(value)] || ''
  }

  return value
}

function extractXlsxRows(sheetXml, sharedStrings) {
  const rows = []
  const rowReg = /<row[\s\S]*?<\/row>/g
  let rowMatch

  while ((rowMatch = rowReg.exec(sheetXml))) {
    const rowXml = rowMatch[0]
    const row = []
    const cellReg = /<c\b(?:(?!<c\b)[\s\S])*?(?:\/>|<\/c>)/g
    let cellMatch

    while ((cellMatch = cellReg.exec(rowXml))) {
      const cellXml = cellMatch[0]
      const refMatch = cellXml.match(/\br="([^"]+)"/)
      const columnIndex = refMatch ? columnNameToIndex(getColumnName(refMatch[1])) : row.length
      row[columnIndex] = normalizeText(extractCellText(cellXml, sharedStrings))
    }

    if (row.some(function (value) { return value })) {
      rows.push(row.map(function (value) { return value || '' }))
    }
  }

  return rows
}

function normalizeHeaderName(value) {
  return String(value || '')
    .replace(/\s+/g, '')
    .replace(/[：:]/g, '')
    .toLowerCase()
}

function findHeaderIndex(headers, names) {
  const normalizedNames = names.map(normalizeHeaderName)

  for (let i = 0; i < headers.length; i += 1) {
    if (normalizedNames.indexOf(normalizeHeaderName(headers[i])) > -1) {
      return i
    }
  }

  return -1
}

function getRowValue(row, index) {
  return index > -1 ? normalizeText(row[index]) : ''
}

function isXlsxQuestionHeader(row) {
  return findHeaderIndex(row, ['题干', '题目', '问题', 'question', 'stem', 'title']) > -1
}

function isFixedQuestionTableHeader(row, nextRow) {
  return row.length >= 11 &&
    nextRow &&
    normalizeText(nextRow[0]) &&
    normalizeText(nextRow[10])
}

function resolveXlsxTypeLabel(value, hasOptions) {
  const text = normalizeText(value).toLowerCase()

  if (/多选|multiple/.test(text)) {
    return '多选题'
  }

  if (/判断|judge|true|false/.test(text)) {
    return '判断题'
  }

  if (/填空|fill|blank/.test(text)) {
    return '填空题'
  }

  if (/简答|问答|essay|subjective/.test(text)) {
    return '简答题'
  }

  if (/单选|选择|choice|single/.test(text) || hasOptions) {
    return '选择题'
  }

  return '简答题'
}

function rowsToQuestionText(rows, fallbackName) {
  if (!rows.length) {
    return ''
  }

  const forceFixedColumns = rows[0] &&
    rows[0].length >= 11 &&
    rows.slice(1).some(function (row) {
      return normalizeText(row[0]) && normalizeText(row[10])
    })
  let headerRowIndex = forceFixedColumns ? 0 : rows.findIndex(isXlsxQuestionHeader)
  if (headerRowIndex === -1) {
    headerRowIndex = rows.findIndex(function (row, index) {
      return isFixedQuestionTableHeader(row, rows[index + 1])
    })
  }

  if (headerRowIndex === -1) {
    return rows.map(function (row) {
      return row.filter(Boolean).join(' ')
    }).join('\n')
  }

  const headers = rows[headerRowIndex]
  let titleIndex = findHeaderIndex(headers, ['题干', '题目', '问题', 'question', 'stem', 'title'])
  let typeIndex = findHeaderIndex(headers, ['题型', '类型', 'type'])
  let answerIndex = findHeaderIndex(headers, ['答案', '正确答案', '参考答案', 'answer', 'correctanswer'])
  let analysisIndex = findHeaderIndex(headers, ['解析', '分析', 'analysis', 'explanation'])
  let optionIndexes = 'ABCDEFGH'.split('').map(function (letter) {
    return findHeaderIndex(headers, [
      letter,
      '选项' + letter,
      '选项 ' + letter,
      'option' + letter,
      'option ' + letter
    ])
  })
  const useFixedColumns = forceFixedColumns || isFixedQuestionTableHeader(headers, rows[headerRowIndex + 1])

  if (useFixedColumns) {
    titleIndex = 0
    typeIndex = 1
    optionIndexes = [2, 3, 4, 5, 6, 7, 8, 9]
    answerIndex = 10
    analysisIndex = 11
  }
  const lines = []
  let currentTypeLabel = ''
  let questionNumber = 1

  lines.push('题库：' + (fallbackName || '导入题库'))

  rows.slice(headerRowIndex + 1).forEach(function (row) {
    const title = getRowValue(row, titleIndex)
    if (!title) {
      return
    }

    const options = optionIndexes.map(function (optionIndex, index) {
      const value = getRowValue(row, optionIndex)
      return value ? String.fromCharCode(65 + index) + '. ' + value : ''
    }).filter(Boolean)
    const typeLabel = resolveXlsxTypeLabel(getRowValue(row, typeIndex), options.length > 0)
    const answer = getRowValue(row, answerIndex)
    const analysis = getRowValue(row, analysisIndex)

    if (typeLabel !== currentTypeLabel) {
      lines.push('')
      lines.push(typeLabel)
      currentTypeLabel = typeLabel
    }

    lines.push(questionNumber + '. ' + title)
    questionNumber += 1
    options.forEach(function (option) {
      lines.push(option)
    })

    if (answer) {
      lines.push('答案：' + answer)
    }

    if (analysis) {
      lines.push('解析：' + analysis)
    }
  })

  return normalizeText(lines.join('\n'))
}

function extractSheetPathByRelId(relId, relsXml) {
  const relReg = /<Relationship\b[^>]*>/g
  let relMatch

  while ((relMatch = relReg.exec(String(relsXml || '')))) {
    const relXml = relMatch[0]
    if (relXml.indexOf('Id="' + relId + '"') === -1) {
      continue
    }

    const targetMatch = relXml.match(/\bTarget="([^"]+)"/)
    if (targetMatch) {
      return targetMatch[1].indexOf('worksheets/') === 0
        ? '/xl/' + targetMatch[1]
        : '/xl/worksheets/' + targetMatch[1].replace(/^.*\//, '')
    }
  }

  return '/xl/worksheets/sheet1.xml'
}

function extractSheetPaths(workbookXml, relsXml) {
  const paths = []
  const sheetReg = /<sheet\b[^>]*\br:id="([^"]+)"[^>]*>/g
  let sheetMatch

  while ((sheetMatch = sheetReg.exec(String(workbookXml || '')))) {
    const sheetXml = sheetMatch[0]
    if (/\bstate="hidden"/.test(sheetXml) || /\bstate="veryHidden"/.test(sheetXml)) {
      continue
    }

    paths.push(extractSheetPathByRelId(sheetMatch[1], relsXml))
  }

  return paths.length ? paths : ['/xl/worksheets/sheet1.xml']
}

function extractXlsxTextFromEntries(entries, fallbackName) {
  const sharedStringsXml = readZipTextEntry(entries, ['xl/sharedStrings.xml'])
  const sharedStrings = extractSharedStrings(sharedStringsXml)
  const workbookXml = readZipTextEntry(entries, ['xl/workbook.xml'])
  const relsXml = readZipTextEntry(entries, ['xl/_rels/workbook.xml.rels'])
  const sheetPaths = extractSheetPaths(workbookXml, relsXml)
  const texts = sheetPaths.map(function (sheetPath) {
    const sheetXml = readZipTextEntry(entries, [
      sheetPath,
      sheetPath.replace(/^\/+/, ''),
      'xl/' + sheetPath.replace(/^\/+/, '').replace(/^xl\//, '')
    ])
    return sheetXml ? rowsToQuestionText(extractXlsxRows(sheetXml, sharedStrings), fallbackName) : ''
  }).filter(Boolean)

  return normalizeText(texts.join('\n\n'))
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
    return readFile(file.path).then(function (buffer) {
      const entries = extractZipEntries(buffer)
      const documentXml = readZipTextEntry(entries, ['word/document.xml'])

      if (!documentXml) {
        throw new Error('未读取到 Word 正文内容，请确认文件未损坏。')
      }

      return assertReadableExtractedText(extractDocxText(documentXml), 'docx')
    })
  }

  if (ext === 'xlsx') {
    return readFile(file.path).then(function (buffer) {
      const entries = extractZipEntries(buffer)
      const text = extractXlsxTextFromEntries(entries, stripExt(file.name || file.path))

      if (!text) {
        throw new Error('未读取到 Excel 表格内容，请确认工作表中已填写题目。')
      }

      return text
    })
  }

  if (ext === 'pdf') {
    return readFile(file.path).then(function (buffer) {
      const pdfText = arrayBufferToLatin1(buffer)
      const text = extractMappedPdfText(pdfText) || extractPdfText(pdfText)

      if (!text) {
        throw new Error('未能从 PDF 中读取到文字，请确认不是扫描图片 PDF。')
      }

      return assertReadableExtractedText(text, 'pdf')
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
  readTextFromFile: readTextFromFile,
  getFileExt: getFileExt,
  detectTextQuality: detectTextQuality
}
