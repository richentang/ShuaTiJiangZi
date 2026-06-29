const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')

exports.main = async function () {
  const result = await banksCollection.where({
    sourceType: 'system'
  }).orderBy('updatedAt', 'desc').get()

  return {
    banks: (result.data || []).map(function (item) {
      return {
        id: item.bankId,
        name: item.name,
        description: item.description || '',
        questionCount: Number(item.questionCount) || 0,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        sourceType: item.sourceType || 'system',
        ownerOpenId: item.ownerOpenId || 'system',
        creatorOpenId: item.creatorOpenId || 'system',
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
  }
}
