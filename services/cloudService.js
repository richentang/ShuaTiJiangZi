function ensureCloudReady() {
  if (!wx.cloud) {
    throw new Error('当前基础库不支持云开发，请升级微信开发者工具基础库。')
  }
}

function callFunction(name, data) {
  ensureCloudReady()
  return wx.cloud.callFunction({
    name: name,
    data: data || {}
  })
}

function database() {
  ensureCloudReady()
  return wx.cloud.database()
}

function getTempFileURL(fileList) {
  ensureCloudReady()
  return wx.cloud.getTempFileURL({
    fileList: fileList || []
  })
}

function uploadFile(cloudPath, filePath) {
  ensureCloudReady()
  return wx.cloud.uploadFile({
    cloudPath: cloudPath,
    filePath: filePath
  })
}

module.exports = {
  callFunction: callFunction,
  database: database,
  getTempFileURL: getTempFileURL,
  uploadFile: uploadFile
}
