const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('study_records')

function startOfDay(timestamp) {
  const date = new Date(timestamp)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

exports.main = async function () {
  const wxContext = cloud.getWXContext()
  const result = await collection.where({
    _openid: wxContext.OPENID
  }).orderBy('answeredAt', 'desc').get()

  const records = result.data || []
  const todayStart = startOfDay(Date.now())
  const todayRecords = records.filter(function (item) {
    return Number(item.answeredAt || 0) >= todayStart
  })

  const totalCount = records.length
  const correctCount = records.filter(function (item) {
    return !!item.isCorrect
  }).length
  const todayCount = todayRecords.length
  const todayMinutes = Math.ceil(todayRecords.reduce(function (sum, item) {
    return sum + (Number(item.duration) || 0)
  }, 0) / 60)

  return {
    records: records.map(function (item) {
      return {
        id: item.recordId,
        questionId: item.questionId,
        bankId: item.bankId,
        userAnswer: item.userAnswer,
        isCorrect: !!item.isCorrect,
        duration: Number(item.duration) || 0,
        answeredAt: item.answeredAt,
        updatedAt: item.updatedAt
      }
    }),
    stats: {
      totalCount: totalCount,
      correctCount: correctCount,
      accuracy: totalCount ? Math.round((correctCount / totalCount) * 100) : 0,
      todayCount: todayCount,
      todayMinutes: todayMinutes
    }
  }
}
