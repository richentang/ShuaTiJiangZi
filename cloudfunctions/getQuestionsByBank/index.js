const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command
const banksCollection = db.collection('question_banks')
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
  }).sort(function (left, right) {
    return (Number(left.sort) || 0) - (Number(right.sort) || 0)
  })
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const bankId = event && event.bankId ? String(event.bankId) : ''

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  const bankResult = await banksCollection.where(_.or([
    {
      ownerOpenId: wxContext.OPENID,
      bankId: bankId
    },
    {
      sourceType: 'system',
      bankId: bankId
    }
  ])).limit(1).get()

  const banks = (bankResult.data || []).map(function (item) {
    return {
      id: item.bankId,
      name: item.name,
      description: item.description || '',
      questionCount: Number(item.questionCount) || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      sourceType: item.sourceType || 'user',
      ownerOpenId: item.ownerOpenId,
      creatorOpenId: item.creatorOpenId,
      category: item.category || '',
      categoryName: item.categoryName || '',
      importMode: item.importMode || '',
      aiCompletionStatus: item.aiCompletionStatus || '',
      aiCompletionMissingCount: Number(item.aiCompletionMissingCount) || 0,
      aiCompletionUpdatedAt: item.aiCompletionUpdatedAt || 0,
      aiCompletionCompletedAt: item.aiCompletionCompletedAt || 0,
      aiCompletionError: item.aiCompletionError || ''
    }
  })

  const questionsResult = await questionsCollection.where(_.or([
    {
      ownerOpenId: wxContext.OPENID,
      bankId: bankId
    },
    {
      ownerOpenId: 'system',
      bankId: bankId
    }
  ])).orderBy('sort', 'asc').get()
  const mergedQuestions = mergeQuestionsByOwner(questionsResult.data || [], wxContext.OPENID)

  return {
    banks: banks,
    questions: mergedQuestions.map(mapQuestion)
  }
}
