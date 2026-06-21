const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const collection = db.collection('user_settings')

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const source = event && event.settings ? event.settings : {}
  const now = Date.now()
  const payload = Object.assign({}, source, {
    updatedAt: now
  })

  const existed = await collection.where({
    _openid: wxContext.OPENID
  }).limit(1).get()

  if (existed.data && existed.data.length) {
    await collection.doc(existed.data[0]._id).update({
      data: payload
    })

    return {
      settings: Object.assign({}, existed.data[0], payload)
    }
  }

  const createPayload = Object.assign({}, payload, {
    createdAt: source.createdAt || now
  })

  const result = await collection.add({
    data: createPayload
  })

  return {
    settings: Object.assign({
      _id: result._id,
      _openid: wxContext.OPENID
    }, createPayload)
  }
}
