const cloudService = require('./cloudService')
const storage = require('../utils/storage')

const SESSION_KEY = storage.STORAGE_KEYS.LOGIN_SESSION

function getSession() {
  return storage.getLoginSession()
}

function setSession(session) {
  storage.saveLoginSession(session || null)
  return session || null
}

function saveUserProfile(profile) {
  storage.saveUserProfile(profile || null)
  return profile || null
}

function clearSession() {
  storage.clearLoginState()
}

function normalizeProfile(result) {
  if (!result || !result.user) {
    return null
  }

  const user = result.user
  return {
    _id: user._id,
    _openid: user._openid,
    nickName: user.nickName || '',
    avatarUrl: user.avatarUrl || '',
    createdAt: user.createdAt || '',
    updatedAt: user.updatedAt || '',
    lastLoginAt: user.lastLoginAt || ''
  }
}

function normalizeSession(result) {
  if (!result) {
    return null
  }

  return {
    openid: result.openid || '',
    appid: result.appid || '',
    unionid: result.unionid || '',
    lastLoginAt: result.lastLoginAt || '',
    userId: result.user && result.user._id ? result.user._id : ''
  }
}

function syncLocalAuth(result) {
  const session = normalizeSession(result)
  const profile = normalizeProfile(result)

  if (session) {
    setSession(session)
  }

  if (profile) {
    saveUserProfile(profile)
  }

  return {
    session: session,
    user: profile
  }
}

function login(profile) {
  return cloudService.callFunction('login', {
    profile: profile || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    return syncLocalAuth(result)
  })
}

function getUserProfile() {
  return cloudService.callFunction('getUserProfile').then(function (res) {
    const result = res && res.result ? res.result : null
    const authState = syncLocalAuth(result)
    return authState.user
  })
}

function updateUserProfile(profile) {
  return cloudService.callFunction('updateUserProfile', {
    profile: profile || {}
  }).then(function (res) {
    const result = res && res.result ? res.result : null
    const authState = syncLocalAuth(result)
    return authState.user
  })
}

function restoreSession() {
  const session = getSession()
  if (!session || !session.openid) {
    return Promise.resolve(null)
  }

  return getUserProfile().catch(function (error) {
    console.warn('获取云端用户信息失败', error)
    return storage.getUserProfile()
  })
}

module.exports = {
  SESSION_KEY: SESSION_KEY,
  getSession: getSession,
  setSession: setSession,
  clearSession: clearSession,
  login: login,
  getUserProfile: getUserProfile,
  updateUserProfile: updateUserProfile,
  restoreSession: restoreSession
}
