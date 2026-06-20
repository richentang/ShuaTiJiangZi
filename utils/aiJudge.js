function mockAiJudge(question, userAnswer) {
  const text = String(userAnswer || '').trim()
  const correct = text.length >= 12

  return {
    correct: correct,
    answer: text,
    analysis: correct
      ? 'AI mock 判定：回答具备基本描述，暂判正确。'
      : 'AI mock 判定：回答过短，建议补充关键概念。'
  }
}

module.exports = {
  mockAiJudge: mockAiJudge
}
