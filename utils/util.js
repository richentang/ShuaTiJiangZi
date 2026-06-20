function formatNumber(n) {
  n = n.toString()
  return n[1] ? n : '0' + n
}

function formatTime(date) {
  if (!(date instanceof Date)) {
    date = new Date(date)
  }

  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()

  return [year, month, day].map(formatNumber).join('/') + ' ' + [hour, minute, second].map(formatNumber).join(':')
}

function formatDate(date) {
  if (!(date instanceof Date)) {
    date = new Date(date)
  }
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(formatNumber).join('-')
}

function clone(data) {
  return JSON.parse(JSON.stringify(data))
}

function generateId(prefix) {
  return (prefix || 'id') + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
}

function debounce(fn, delay) {
  let timer = null
  return function () {
    const context = this
    const args = arguments
    clearTimeout(timer)
    timer = setTimeout(function () {
      fn.apply(context, args)
    }, delay)
  }
}

module.exports = {
  formatTime: formatTime,
  formatDate: formatDate,
  clone: clone,
  generateId: generateId,
  debounce: debounce
}
