const bankService = require('./services/bankService')
const wrongBookService = require('./services/wrongBookService')
const quizService = require('./services/quizService')
const userService = require('./services/userService')

App({
  onLaunch() {
    bankService.initStorage()
  },

  onHide() {
    // 小程序切后台时可用于持久化临时状态，第一阶段无需处理
  },

  globalData: {
    appName: '刷题匠'
  }
})
