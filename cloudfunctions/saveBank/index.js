const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')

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
  const source = event && event.bank ? event.bank : {}
  const now = Date.now()
  const bankId = source.id || ('bank_' + now)
  const payload = {
    bankId: bankId,
    name: source.name || '未命名题库',
    description: source.description || '',
    questionCount: Number(source.questionCount) || 0,
    updatedAt: now,
    ownerOpenId: wxContext.OPENID,
    creatorOpenId: source.creatorOpenId || wxContext.OPENID
  }

  const existed = await banksCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).limit(1).get()

  if (existed.data && existed.data.length) {
    await banksCollection.doc(existed.data[0]._id).update({
      data: payload
    })
  } else {
    await banksCollection.add({
      data: Object.assign({}, payload, {
        createdAt: source.createdAt || now
      })
    })
  }

  return {
    bankId: bankId,
    banks: await listBanks(wxContext.OPENID)
  }
}
