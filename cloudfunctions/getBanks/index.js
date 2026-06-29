const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

exports.main = async function () {
  const wxContext = cloud.getWXContext()
  const banksResult = await banksCollection.where({
    ownerOpenId: wxContext.OPENID
  }).orderBy('updatedAt', 'desc').get()

  const banks = (banksResult.data || []).map(function (item) {
    return {
      id: item.bankId,
      name: item.name,
      description: item.description || '',
      questionCount: Number(item.questionCount) || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      ownerOpenId: item.ownerOpenId || wxContext.OPENID,
      creatorOpenId: item.creatorOpenId || wxContext.OPENID,
      sourceType: item.sourceType || 'user',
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

  let questions = []

  if (banks.length) {
    const bankIds = banks.map(function (item) {
      return item.id
    })

    const questionsResult = await questionsCollection.where({
      ownerOpenId: wxContext.OPENID,
      bankId: db.command.in(bankIds)
    }).orderBy('sort', 'asc').get()

    questions = (questionsResult.data || []).map(function (item) {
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
    })
  }

  return {
    banks: banks,
    questions: questions
  }
}
