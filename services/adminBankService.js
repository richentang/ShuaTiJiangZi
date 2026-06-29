const cloudService = require('./cloudService')

function publishBankAsSystem(bankId, options) {
  return cloudService.callFunction('publishBankAsSystem', {
    bankId: bankId,
    keepCreatorOpenId: !!(options && options.keepCreatorOpenId),
    category: options && options.category ? String(options.category) : '',
    categoryName: options && options.categoryName ? String(options.categoryName) : ''
  }).then(function (res) {
    return res && res.result ? res.result : null
  })
}

module.exports = {
  publishBankAsSystem: publishBankAsSystem
}
