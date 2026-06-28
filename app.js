const bankService = require('./services/bankService')
const wrongBookService = require('./services/wrongBookService')
const quizService = require('./services/quizService')
const userService = require('./services/userService')
const authService = require('./services/authService')
const personalDataService = require('./services/personalDataService')

const CLOUD_ENV_ID = 'shuatijiang-d5g3g0jyd592a4d6d'

App({
  onLaunch() {
    if (wx.cloud) {
      wx.cloud.init({
        env: CLOUD_ENV_ID,
        traceUser: true
      })
    } else {
      console.warn('请使用支持云开发的基础库版本')
    }

    bankService.initStorage()
    authService.restoreSession().then(function (user) {
      if (user) {
        personalDataService.syncAll()
      }
    })
  },

  onHide() {
    // 小程序切到后台时，当前阶段无需额外处理
  },

  globalData: {
    appName: '刷题匠',
    cloudEnvId: CLOUD_ENV_ID
  }
})
