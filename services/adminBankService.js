const cloudService = require('./cloudService')

function publishBankAsSystem(bankId, options) {
  return cloudService.callFunction('publishBankAsSystem', {
    bankId: bankId,
    keepCreatorOpenId: !!(options && options.keepCreatorOpenId)
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

module.exports = {
  publishBankAsSystem: publishBankAsSystem
}
