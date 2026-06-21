const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('wrong_questions')

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const action = event && event.action ? event.action : 'upsert'
  const payload = event && event.payload ? event.payload : {}
  const questionId = payload.questionId || ''

  if (!questionId) {
    throw new Error('QUESTION_ID_REQUIRED')
  }

  const existed = await collection.where({
    _openid: wxContext.OPENID,
    questionId: questionId
  }).limit(1).get()

  if (action === 'remove') {
    if (existed.data && existed.data.length) {
      await collection.doc(existed.data[0]._id).remove()
    }
  } else {
    const updatePayload = {
      questionId: questionId,
      bankId: payload.bankId || '',
      userAnswer: payload.userAnswer || '',
      answer: payload.answer || '',
      updatedAt: Date.now()
    }

    if (existed.data && existed.data.length) {
      await collection.doc(existed.data[0]._id).update({
        data: updatePayload
      })
    } else {
      await collection.add({
        data: Object.assign({}, updatePayload, {
          createdAt: Date.now()
        })
      })
    }
  }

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
