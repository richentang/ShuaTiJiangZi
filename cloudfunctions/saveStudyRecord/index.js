const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('study_records')

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const source = event && event.record ? event.record : {}
  const now = Date.now()
  const payload = {
    questionId: source.questionId || '',
    bankId: source.bankId || '',
    userAnswer: source.userAnswer || '',
    isCorrect: !!source.isCorrect,
    duration: Number(source.duration) || 0,
    answeredAt: source.answeredAt || now,
    updatedAt: now
  }

  const recordId = source.id || ''

  if (recordId) {
    const existed = await collection.where({
      _openid: wxContext.OPENID,
      recordId: recordId
    }).limit(1).get()

    if (existed.data && existed.data.length) {
      await collection.doc(existed.data[0]._id).update({
        data: payload
      })
      return {
        saved: true,
        record: Object.assign({}, existed.data[0], payload)
      }
    }
  }

  const createPayload = Object.assign({}, payload, {
    recordId: recordId || ('record_' + now)
  })

  const result = await collection.add({
    data: createPayload
  })

  return {
    saved: true,
    record: Object.assign({
      _id: result._id,
      _openid: wxContext.OPENID
    }, createPayload)
  }
}
