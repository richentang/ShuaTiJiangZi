const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const usersCollection = db.collection('users')

function sanitizeProfile(profile) {
  const source = profile || {}
  return {
    nickName: typeof source.nickName === 'string' ? source.nickName.trim() : '',
    avatarUrl: typeof source.avatarUrl === 'string' ? source.avatarUrl.trim() : ''
  }
}

async function findUserByOpenid(openid) {
  const result = await usersCollection.where({
    _openid: openid
  }).limit(1).get()

  return result.data && result.data.length ? result.data[0] : null
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const profile = sanitizeProfile(event && event.profile)
  const user = await findUserByOpenid(wxContext.OPENID)

  if (!user) {
    throw new Error('USER_NOT_FOUND')
  }

  const updatePayload = {
    updatedAt: Date.now()
  }

  if (profile.nickName) {
    updatePayload.nickName = profile.nickName
  }

  if (profile.avatarUrl) {
    updatePayload.avatarUrl = profile.avatarUrl
  }

  await usersCollection.doc(user._id).update({
    data: updatePayload
  })

  return {
    openid: wxContext.OPENID,
    appid: wxContext.APPID,
    unionid: wxContext.UNIONID || '',
    user: Object.assign({}, user, updatePayload)
  }
}
