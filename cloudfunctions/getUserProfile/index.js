const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const usersCollection = db.collection('users')

async function findUserByOpenid(openid) {
  const result = await usersCollection.where({
    _openid: openid
  }).limit(1).get()

  return result.data && result.data.length ? result.data[0] : null
}

exports.main = async function () {
  const wxContext = cloud.getWXContext()
  const user = await findUserByOpenid(wxContext.OPENID)

  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID || '',
    user: user
  }
}
