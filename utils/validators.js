function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function isValidBankName(name) {
  return isNonEmptyString(name) && name.trim().length <= 50
}

function isValidQuestion(question) {
  if (!question || !isNonEmptyString(question.question)) {
    return false
  }

  if (question.type === 'single' || question.type === 'multiple' || question.type === 'judge') {
    return Array.isArray(question.options) && question.options.length >= 2
  }

  if (question.type === 'fill') {
    return question.answer !== undefined && question.answer !== null && String(question.answer) !== ''
  }

  if (question.type === 'essay') {
    return true
  }

  return false
}

module.exports = {
  isNonEmptyString: isNonEmptyString,
  isValidBankName: isValidBankName,
  isValidQuestion: isValidQuestion
}
