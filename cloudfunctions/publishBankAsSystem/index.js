const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

async function getAllQuestionsByBank(openid, bankId) {
  const countResult = await questionsCollection.where({
    ownerOpenId: openid,
    bankId: bankId
  }).count()
  const total = countResult.total || 0
  const batchSize = 100
  const tasks = []

  for (let offset = 0; offset < total; offset += batchSize) {
    tasks.push(
      questionsCollection.where({
        ownerOpenId: openid,
        bankId: bankId
      }).skip(offset).limit(batchSize).get()
    )
  }

  const list = await Promise.all(tasks)
  return list.reduce(function (all, item) {
    return all.concat(item.data || [])
  }, [])
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const bankId = event && event.bankId ? String(event.bankId) : ''
  const creatorMode = event && event.keepCreatorOpenId ? 'keep' : 'system'
  const now = Date.now()

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  const bankResult = await banksCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).limit(1).get()

  if (!bankResult.data || !bankResult.data.length) {
    throw new Error('BANK_NOT_FOUND_OR_NO_PERMISSION')
  }

  const bankDoc = bankResult.data[0]
  const questionDocs = await getAllQuestionsByBank(wxContext.OPENID, bankId)

  await banksCollection.doc(bankDoc._id).update({
    data: {
      sourceType: 'system',
      ownerOpenId: 'system',
      creatorOpenId: creatorMode === 'keep'
        ? (bankDoc.creatorOpenId || wxContext.OPENID)
        : 'system',
      updatedAt: now
    }
  })

  await Promise.all(questionDocs.map(function (item) {
    return questionsCollection.doc(item._id).update({
      data: {
        ownerOpenId: 'system',
        updatedAt: now
      }
    })
  }))

  return {
    success: true,
    bankId: bankId,
    updatedQuestionCount: questionDocs.length,
    sourceType: 'system',
    ownerOpenId: 'system',
    creatorOpenId: creatorMode === 'keep'
      ? (bankDoc.creatorOpenId || wxContext.OPENID)
      : 'system'
  }
}
