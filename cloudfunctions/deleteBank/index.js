const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

async function listBanks(openid) {
  const result = await banksCollection.where({
    ownerOpenId: openid
  }).orderBy('updatedAt', 'desc').get()

  return (result.data || []).map(function (item) {
    return {
      id: item.bankId,
      name: item.name,
      description: item.description || '',
      questionCount: Number(item.questionCount) || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      ownerOpenId: item.ownerOpenId,
      creatorOpenId: item.creatorOpenId
    }
  })
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const bankId = event && event.bankId ? String(event.bankId) : ''

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  const existed = await banksCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).limit(1).get()

  if (existed.data && existed.data.length) {
    await banksCollection.doc(existed.data[0]._id).remove()
  }

  const questionsResult = await questionsCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).get()

  await Promise.all((questionsResult.data || []).map(function (item) {
    return questionsCollection.doc(item._id).remove()
  }))

  return {
    banks: await listBanks(wxContext.OPENID),
    questions: []
  }
}
