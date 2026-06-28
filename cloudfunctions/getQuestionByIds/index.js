const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command
const questionsCollection = db.collection('questions')

function mapQuestion(item) {
  return {
    id: item.questionId,
    bankId: item.bankId,
    type: item.type,
    typeLabel: item.typeLabel || '',
    title: item.stem,
    options: item.options || [],
    answer: item.answer,
    answerText: item.answerText || '',
    analysis: item.analysis || '',
    analysisSource: item.analysisSource || '',
    difficulty: item.difficulty || 'normal',
    tags: item.tags || [],
    sort: Number(item.sort) || 0,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    materialLabel: item.materialLabel || '',
    materialTitle: item.materialTitle || '',
    materialContent: item.materialContent || '',
    blankCount: Number(item.blankCount) || 0,
    answerOrdered: !!item.answerOrdered,
    caseSensitive: !!item.caseSensitive
  }
}

function mergeQuestionsByOwner(items, openid) {
  const questionMap = {}

  ;(items || []).forEach(function (item) {
    const key = String(item.questionId)
    const current = questionMap[key]

    if (!current) {
      questionMap[key] = item
      return
    }

    if (String(item.ownerOpenId) === String(openid)) {
      questionMap[key] = Object.assign({}, current, item)
    }
  })

  return Object.keys(questionMap).map(function (key) {
    return questionMap[key]
  })
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const questionIds = Array.isArray(event && event.questionIds) ? event.questionIds.filter(Boolean) : []

  if (!questionIds.length) {
    return {
      questions: []
    }
  }

  const result = await questionsCollection.where(_.or([
    {
      ownerOpenId: wxContext.OPENID,
      questionId: _.in(questionIds)
    },
    {
      ownerOpenId: 'system',
      questionId: _.in(questionIds)
    }
  ])).get()
  const mergedQuestions = mergeQuestionsByOwner(result.data || [], wxContext.OPENID)

  return {
    questions: mergedQuestions.map(mapQuestion)
  }
}
