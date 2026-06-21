exports.main = async function (event, context) {
  return {
    success: true,
    message: 'pong',
    event: event || {},
    timestamp: Date.now()
  }
}
