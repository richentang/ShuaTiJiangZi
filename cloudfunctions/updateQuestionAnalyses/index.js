const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const questionsCollection = db.collection('questions')
const BATCH_SIZE = 20

function trim(value) {
  return String(value === undefined || value === null ? '' : value).trim()
}

function toQuestionIdList(questions) {
  return (Array.isArray(questions) ? questions : []).map(function (item) {
    return {
      id: trim(item && item.id),
      analysis: trim(item && item.analysis),
      analysisSource: trim(item && item.analysisSource) === 'ai' ? 'ai' : 'manual'
    }
  }).filter(function (item) {
    return item.id && item.analysis
  })
}

function toUserOwnedQuestionDoc(systemQuestion, openid, analysis, analysisSource, updatedAt) {
  return {
    questionId: systemQuestion.questionId,
    bankId: systemQuestion.bankId,
    stem: systemQuestion.stem || '',
    type: systemQuestion.type || 'single',
    typeLabel: systemQuestion.typeLabel || '',
    options: systemQuestion.options || [],
    answer: systemQuestion.answer,
    answerText: systemQuestion.answerText || '',
    analysis: analysis,
    analysisSource: analysisSource || 'ai',
    difficulty: systemQuestion.difficulty || 'normal',
    tags: systemQuestion.tags || [],
    sort: systemQuestion.sort === undefined ? 0 : systemQuestion.sort,
    createdAt: systemQuestion.createdAt || updatedAt,
    updatedAt: updatedAt,
    ownerOpenId: openid,
    materialLabel: systemQuestion.materialLabel || '',
    materialTitle: systemQuestion.materialTitle || '',
    materialContent: systemQuestion.materialContent || '',
    blankCount: Number(systemQuestion.blankCount) || 0,
    answerOrdered: !!systemQuestion.answerOrdered,
    caseSensitive: !!systemQuestion.caseSensitive
  }
}

async function runInBatches(items, handler) {
  for (let index = 0; index < items.length; index += BATCH_SIZE) {
    const chunk = items.slice(index, index + BATCH_SIZE)
    await Promise.all(chunk.map(handler))
  }
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const payload = event && event.payload ? event.payload : {}
  const bankId = trim(payload.bankId)
  const questions = toQuestionIdList(payload.questions)

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  if (!questions.length) {
    return {
      updatedCount: 0
    }
  }

  const questionIds = questions.map(function (item) {
    return item.id
  })
  const existed = await questionsCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId,
    questionId: db.command.in(questionIds)
  }).get()
  const systemQuestions = await questionsCollection.where({
    ownerOpenId: 'system',
    bankId: bankId,
    questionId: db.command.in(questionIds)
  }).get()

  const docMap = {}
  ;(existed.data || []).forEach(function (item) {
    docMap[String(item.questionId)] = item
  })
  const systemDocMap = {}
  ;(systemQuestions.data || []).forEach(function (item) {
    systemDocMap[String(item.questionId)] = item
  })

  let updatedCount = 0
  const now = Date.now()

  await runInBatches(questions, async function (item) {
    const current = docMap[item.id]
    const systemCurrent = systemDocMap[item.id]

    if (current) {
      if (trim(current.analysis)) {
        return
      }

      await questionsCollection.doc(current._id).update({
        data: {
          analysis: item.analysis,
          analysisSource: item.analysisSource || 'ai',
          updatedAt: now
        }
      })

      updatedCount += 1
      return
    }

    if (!systemCurrent) {
      return
    }

    await questionsCollection.add({
      data: toUserOwnedQuestionDoc(
        systemCurrent,
        wxContext.OPENID,
        item.analysis,
        item.analysisSource || 'ai',
        now
      )
    })

    updatedCount += 1
  })

  return {
    updatedCount: updatedCount
  }
}
