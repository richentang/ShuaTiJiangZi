const cloud = require('wx-server-sdk')
const crypto = require('crypto')
const https = require('https')
const zlib = require('zlib')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const OCR_HOST = 'ocr.tencentcloudapi.com'
const OCR_VERSION = '2018-11-19'
const OCR_ACTION = 'GeneralBasicOCR'
const OCR_SERVICE = 'ocr'
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'bmp', 'webp']

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function sha256(value, encoding) {
  return crypto.createHash('sha256').update(value).digest(encoding || 'hex')
}

function hmacSha256(key, value, encoding) {
  return crypto.createHmac('sha256', key).update(value).digest(encoding)
}

function getUtcDate(timestamp) {
  return new Date(timestamp * 1000).toISOString().slice(0, 10)
}

function requestJson(options, body) {
  return new Promise(function (resolve, reject) {
    const req = https.request(options, function (res) {
      let raw = ''
      res.setEncoding('utf8')
      res.on('data', function (chunk) {
        raw += chunk
      })
      res.on('end', function () {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error('OCR_HTTP_' + res.statusCode + ':' + raw))
          return
        }

        try {
          resolve(JSON.parse(raw))
        } catch (error) {
          reject(error)
        }
      })
    })

    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

function buildAuthorization(secretId, secretKey, timestamp, body) {
  const algorithm = 'TC3-HMAC-SHA256'
  const date = getUtcDate(timestamp)
  const canonicalHeaders = 'content-type:application/json; charset=utf-8\nhost:' + OCR_HOST + '\n'
  const signedHeaders = 'content-type;host'
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    sha256(body)
  ].join('\n')
  const credentialScope = date + '/' + OCR_SERVICE + '/tc3_request'
  const stringToSign = [
    algorithm,
    String(timestamp),
    credentialScope,
    sha256(canonicalRequest)
  ].join('\n')
  const secretDate = hmacSha256('TC3' + secretKey, date)
  const secretService = hmacSha256(secretDate, OCR_SERVICE)
  const secretSigning = hmacSha256(secretService, 'tc3_request')
  const signature = hmacSha256(secretSigning, stringToSign, 'hex')

  return algorithm +
    ' Credential=' + secretId + '/' + credentialScope +
    ', SignedHeaders=' + signedHeaders +
    ', Signature=' + signature
}

async function getFileUrl(fileID) {
  const result = await cloud.getTempFileURL({
    fileList: [fileID]
  })
  const item = result.fileList && result.fileList[0]

  if (!item || !item.tempFileURL) {
    throw new Error('OCR_FILE_URL_FAILED')
  }

  return item.tempFileURL
}

async function getFileBuffer(fileID) {
  const result = await cloud.downloadFile({
    fileID: fileID
  })

  if (!result || !result.fileContent) {
    throw new Error('OCR_FILE_DOWNLOAD_FAILED')
  }

  return result.fileContent
}

async function callTencentOcr(params) {
  const secretId = trim(process.env.OCR_SECRET_ID || process.env.OCR_SECRETID || process.env.TENCENT_SECRET_ID)
  const secretKey = trim(process.env.OCR_SECRET_KEY || process.env.OCR_SECRETKEY || process.env.TENCENT_SECRET_KEY)
  const region = trim(process.env.OCR_REGION || 'ap-guangzhou')

  if (!secretId || !secretKey) {
    throw new Error('OCR_SECRET_MISSING: 请在 ocrExtractText 云函数环境变量中配置 OCR_SECRET_ID 和 OCR_SECRET_KEY')
  }

  const body = JSON.stringify(params)
  const timestamp = Math.floor(Date.now() / 1000)
  const authorization = buildAuthorization(secretId, secretKey, timestamp, body)

  const result = await requestJson({
    hostname: OCR_HOST,
    method: 'POST',
    path: '/',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json; charset=utf-8',
      Host: OCR_HOST,
      'X-TC-Action': OCR_ACTION,
      'X-TC-Version': OCR_VERSION,
      'X-TC-Timestamp': String(timestamp),
      'X-TC-Region': region
    }
  }, body)
  const response = result && result.Response ? result.Response : {}

  if (response.Error) {
    throw new Error(response.Error.Code + ':' + response.Error.Message)
  }

  return response
}

function buildTextFromOcrResponse(response) {
  return (Array.isArray(response.TextDetections) ? response.TextDetections : []).map(function (item) {
    return trim(item && item.DetectedText)
  }).filter(Boolean).join('\n')
}

function normalizeOcrLine(line) {
  return trim(line)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/^[\u25cb\u25cf\u25ef\u25c9\u25ce\u2022]\s*/, '')
    .replace(/^[#>*\-\s]+/, '')
    .trim()
}

function stripQuestionPrefix(line) {
  return normalizeOcrLine(line)
    .replace(/^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?\s*/i, '')
    .replace(/^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]\s*/, '')
    .replace(/^[（(]\s*\d{1,4}\s*[）)]\s*/, '')
    .trim()
}

function hasQuestionSignal(line) {
  const text = stripQuestionPrefix(line)

  return /[?？]|_{2,}|____|[（(]\s*[）)]|下列|以下|哪|什么|为什么|如何|怎样|简述|说明|论述|判断|是否|属于|不属于|体现|模式|原则|特征|内容|含义|概念|表现|原因|作用|意义|关系|应当|可以|能够|正确|错误/.test(text)
}

function isQuestionStartLine(line) {
  const text = normalizeOcrLine(line)

  return /^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]\s*\S+/.test(text) ||
    /^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?\s*\S+/.test(text) ||
    /^\d{1,4}\s*[\.、．\)、)]?\s*\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?/.test(text) ||
    hasQuestionSignal(text)
}

function isStandaloneQuestionNumber(line) {
  return /^(?:第\s*)?\d{1,4}\s*[\.、．\)、)]?$/.test(normalizeOcrLine(line))
}

function isOptionLine(line) {
  return /^[\u25cb\u25cf\u25ef\u25c9\u25ce\u2022\s]*[A-H][.\u3001\uff0e)\uff09\u3002\uff1a:、．\s]\s*\S+/i.test(normalizeOcrLine(line))
}

function cleanOcrText(rawText) {
  const lines = trim(rawText)
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map(normalizeOcrLine)
    .filter(Boolean)
  const output = []

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const next = lines[index + 1] || ''

    if (/^第?\s*\d+\s*页\s*(?:\/\s*\d+\s*)?$/.test(line)) {
      continue
    }

    if (isStandaloneQuestionNumber(line)) {
      if (next && (isQuestionStartLine(next) || stripQuestionPrefix(next).length >= 8)) {
        output.push(line.replace(/[\.、．\)、)]?$/, '. ') + next)
        index += 1
      }
      continue
    }

    if (/^\[[^\]]{1,12}\]\s*(?:[（(]\s*\d+\s*分\s*[）)])?$/.test(line) && next) {
      output.push(line + ' ' + next)
      index += 1
      continue
    }

    if (isOptionLine(line)) {
      output.push(line)
      continue
    }

    output.push(line)
  }

  return output.join('\n')
}

async function ocrImage(imageUrl) {
  const response = await callTencentOcr({
    ImageUrl: imageUrl,
    LanguageType: trim(process.env.OCR_LANGUAGE || 'zh')
  })

  return {
    text: cleanOcrText(buildTextFromOcrResponse(response)),
    pageCount: 1,
    processedPages: 1,
    warnings: []
  }
}

async function ocrImageBase64(imageBase64) {
  const response = await callTencentOcr({
    ImageBase64: imageBase64,
    LanguageType: trim(process.env.OCR_LANGUAGE || 'zh')
  })

  return cleanOcrText(buildTextFromOcrResponse(response))
}

function readUInt16LE(buffer, offset) {
  return buffer[offset] | (buffer[offset + 1] << 8)
}

function readUInt32LE(buffer, offset) {
  return (
    buffer[offset] |
    (buffer[offset + 1] << 8) |
    (buffer[offset + 2] << 16) |
    (buffer[offset + 3] << 24)
  ) >>> 0
}

function findZipEndRecord(buffer) {
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset -= 1) {
    if (
      buffer[offset] === 0x50 &&
      buffer[offset + 1] === 0x4b &&
      buffer[offset + 2] === 0x05 &&
      buffer[offset + 3] === 0x06
    ) {
      return offset
    }
  }

  return -1
}

function getZipEntries(buffer) {
  const eocdOffset = findZipEndRecord(buffer)
  const entries = []

  if (eocdOffset === -1) {
    throw new Error('DOCX_ZIP_NOT_FOUND')
  }

  const centralDirectorySize = readUInt32LE(buffer, eocdOffset + 12)
  const centralDirectoryOffset = readUInt32LE(buffer, eocdOffset + 16)
  let cursor = centralDirectoryOffset
  const end = centralDirectoryOffset + centralDirectorySize

  while (cursor + 46 <= end && cursor + 46 <= buffer.length) {
    if (
      buffer[cursor] !== 0x50 ||
      buffer[cursor + 1] !== 0x4b ||
      buffer[cursor + 2] !== 0x01 ||
      buffer[cursor + 3] !== 0x02
    ) {
      break
    }

    const compressionMethod = readUInt16LE(buffer, cursor + 10)
    const compressedSize = readUInt32LE(buffer, cursor + 20)
    const fileNameLength = readUInt16LE(buffer, cursor + 28)
    const extraLength = readUInt16LE(buffer, cursor + 30)
    const commentLength = readUInt16LE(buffer, cursor + 32)
    const localHeaderOffset = readUInt32LE(buffer, cursor + 42)
    const fileName = buffer.slice(cursor + 46, cursor + 46 + fileNameLength).toString('utf8')
    const localNameLength = readUInt16LE(buffer, localHeaderOffset + 26)
    const localExtraLength = readUInt16LE(buffer, localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength
    const compressedData = buffer.slice(dataStart, dataStart + compressedSize)
    let content = null

    if (compressionMethod === 0) {
      content = compressedData
    } else if (compressionMethod === 8) {
      content = zlib.inflateRawSync(compressedData)
    }

    if (content) {
      entries.push({
        name: fileName,
        content: content
      })
    }

    cursor += 46 + fileNameLength + extraLength + commentLength
  }

  return entries
}

function getEntryExt(name) {
  const parts = String(name || '').toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

async function ocrDocxImages(fileID) {
  const maxImages = Math.max(1, Number(process.env.OCR_MAX_IMAGES || 30))
  const buffer = await getFileBuffer(fileID)
  const entries = getZipEntries(buffer)
  const imageEntries = entries.filter(function (entry) {
    const ext = getEntryExt(entry.name)
    return /^word\/media\//i.test(entry.name) && IMAGE_EXTS.indexOf(ext) > -1
  }).slice(0, maxImages)
  const warnings = []
  const texts = []

  if (!imageEntries.length) {
    throw new Error('DOCX_IMAGE_NOT_FOUND')
  }

  for (let index = 0; index < imageEntries.length; index += 1) {
    const entry = imageEntries[index]
    const text = await ocrImageBase64(entry.content.toString('base64'))
    if (text) {
      texts.push(text)
    }
  }

  if (entries.filter(function (entry) {
    return /^word\/media\//i.test(entry.name) && IMAGE_EXTS.indexOf(getEntryExt(entry.name)) > -1
  }).length > maxImages) {
    warnings.push('Word 文档图片较多，当前 OCR 最多处理前 ' + maxImages + ' 张。')
  }

  return {
    text: cleanOcrText(texts.filter(Boolean).join('\n\n')),
    pageCount: imageEntries.length,
    processedPages: imageEntries.length,
    warnings: warnings
  }
}

async function ocrPdf(imageUrl) {
  const maxPages = Math.max(1, Number(process.env.OCR_MAX_PAGES || 20))
  const warnings = []
  const firstResponse = await callTencentOcr({
    ImageUrl: imageUrl,
    LanguageType: trim(process.env.OCR_LANGUAGE || 'zh'),
    IsPdf: true,
    PdfPageNumber: 1
  })
  const pageCount = Math.max(1, Number(firstResponse.PdfPageSize) || 1)
  const targetPages = Math.min(pageCount, maxPages)
  const pages = [buildTextFromOcrResponse(firstResponse)]

  for (let page = 2; page <= targetPages; page += 1) {
    const response = await callTencentOcr({
      ImageUrl: imageUrl,
      LanguageType: trim(process.env.OCR_LANGUAGE || 'zh'),
      IsPdf: true,
      PdfPageNumber: page
    })
    pages.push(buildTextFromOcrResponse(response))
  }

  if (pageCount > maxPages) {
    warnings.push('PDF 共 ' + pageCount + ' 页，当前 OCR 最多处理前 ' + maxPages + ' 页。')
  }

  return {
    text: cleanOcrText(pages.filter(Boolean).join('\n\n')),
    pageCount: pageCount,
    processedPages: targetPages,
    warnings: warnings
  }
}

exports.main = async function (event) {
  const fileID = trim(event && event.fileID)
  const sourceType = trim(event && event.sourceType).toLowerCase()

  if (!fileID) {
    throw new Error('FILE_ID_REQUIRED')
  }

  const result = sourceType === 'docx'
    ? await ocrDocxImages(fileID)
    : (sourceType === 'pdf'
      ? await ocrPdf(await getFileUrl(fileID))
      : await ocrImage(await getFileUrl(fileID)))

  return Object.assign({}, result, {
    meta: {
      usedOcr: true,
      sourceType: sourceType || 'image'
    }
  })
}
