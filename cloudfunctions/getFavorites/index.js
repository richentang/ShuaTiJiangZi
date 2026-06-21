const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('favorites')

exports.main = async function () {
  const wxContext = cloud.getWXContext()
  const result = await collection.where({
    _openid: wxContext.OPENID
  }).orderBy('updatedAt', 'desc').get()

  return {
    favorites: (result.data || []).map(function (item) {
      return {
        questionId: item.questionId,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      }
    })
  }
}
