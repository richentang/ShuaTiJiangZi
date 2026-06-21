const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('favorites')

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const questionId = event && event.questionId ? String(event.questionId) : ''

  if (!questionId) {
    throw new Error('QUESTION_ID_REQUIRED')
  }

  const existed = await collection.where({
    _openid: wxContext.OPENID,
    questionId: questionId
  }).limit(1).get()

  let favorite = false

  if (existed.data && existed.data.length) {
    await collection.doc(existed.data[0]._id).remove()
    favorite = false
  } else {
    await collection.add({
      data: {
        questionId: questionId,
        createdAt: Date.now(),
        updatedAt: Date.now()
      }
    })
    favorite = true
  }

  const result = await collection.where({
    _openid: wxContext.OPENID
  }).orderBy('updatedAt', 'desc').get()

  return {
    favorite: favorite,
    favorites: (result.data || []).map(function (item) {
      return {
        questionId: item.questionId,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      }
    })
  }
}
