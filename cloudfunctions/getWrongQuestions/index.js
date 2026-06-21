const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('wrong_questions')

exports.main = async function () {
  const wxContext = cloud.getWXContext()
  const result = await collection.where({
    _openid: wxContext.OPENID
  }).orderBy('updatedAt', 'desc').get()

  return {
    wrongQuestions: (result.data || []).map(function (item) {
      return {
        questionId: item.questionId,
        bankId: item.bankId,
        userAnswer: item.userAnswer,
        answer: item.answer,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt
      }
    })
  }
}
