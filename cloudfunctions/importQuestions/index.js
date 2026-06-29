const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')
const BATCH_SIZE = 20

async function listBanks(openid) {
  const result = await banksCollection.where({
    ownerOpenId: openid
  }).orderBy('updatedAt', 'desc').get()

  return (result.data || []).map(function (item) {
    return {
      id: item.bankId,
      name: item.name,
      description: item.description || '',
      questionCount: Number(item.questionCount) || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      ownerOpenId: item.ownerOpenId,
      creatorOpenId: item.creatorOpenId,
      sourceType: item.sourceType || 'user',
      category: item.category || '',
      categoryName: item.categoryName || '',
      importMode: item.importMode || '',
      aiCompletionStatus: item.aiCompletionStatus || '',
      aiCompletionMissingCount: Number(item.aiCompletionMissingCount) || 0,
      aiCompletionUpdatedAt: item.aiCompletionUpdatedAt || 0,
      aiCompletionCompletedAt: item.aiCompletionCompletedAt || 0,
      aiCompletionError: item.aiCompletionError || ''
    }
  })
}

async function listQuestions(openid, bankIds) {
  if (!bankIds.length) {
    return []
  }

  const result = await questionsCollection.where({
    ownerOpenId: openid,
    bankId: db.command.in(bankIds)
  }).orderBy('sort', 'asc').get()

  return (result.data || []).map(function (item) {
    return {
      id: item.questionId,
      bankId: item.bankId,
      type: item.type,
      typeLabel: item.typeLabel || '',
      title: item.stem,
      options: item.options || [],
      answer: item.answer,
      answerText: item.answerText || '',
      analysis: item.analysis || '',
      analysisSource: item.analysisSource || '',
      difficulty: item.difficulty || 'normal',
      tags: item.tags || [],
      sort: Number(item.sort) || 0,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      materialLabel: item.materialLabel || '',
      materialTitle: item.materialTitle || '',
      materialContent: item.materialContent || '',
      blankCount: Number(item.blankCount) || 0,
      answerOrdered: !!item.answerOrdered,
      caseSensitive: !!item.caseSensitive
    }
  })
}

function normalizeQuestionRecord(question, bankId, openid, now, index) {
  return {
    questionId: question.id || ('question_' + now + '_' + index),
    bankId: bankId,
    stem: question.title || question.stem || '',
    type: question.type || 'single',
    typeLabel: question.typeLabel || '',
    options: question.options || [],
    answer: question.answer,
    answerText: question.answerText || '',
    analysis: question.analysis || '',
    analysisSource: question.analysisSource || '',
    difficulty: question.difficulty || 'normal',
    tags: question.tags || [],
    sort: question.sort === undefined ? index : question.sort,
    createdAt: question.createdAt || now,
    updatedAt: now,
    ownerOpenId: openid,
    materialLabel: question.materialLabel || '',
    materialTitle: question.materialTitle || '',
    materialContent: question.materialContent || '',
    blankCount: Number(question.blankCount) || 0,
    answerOrdered: !!question.answerOrdered,
    caseSensitive: !!question.caseSensitive
  }
}

function mapQuestionDocToClient(item) {
  return {
    id: item.questionId,
    bankId: item.bankId,
    type: item.type,
    typeLabel: item.typeLabel || '',
    title: item.stem,
    options: item.options || [],
    answer: item.answer,
    answerText: item.answerText || '',
    analysis: item.analysis || '',
    analysisSource: item.analysisSource || '',
    difficulty: item.difficulty || 'normal',
    tags: item.tags || [],
    sort: Number(item.sort) || 0,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    materialLabel: item.materialLabel || '',
    materialTitle: item.materialTitle || '',
    materialContent: item.materialContent || '',
    blankCount: Number(item.blankCount) || 0,
    answerOrdered: !!item.answerOrdered,
    caseSensitive: !!item.caseSensitive
  }
}

async function runInBatches(items, handler) {
  for (let index = 0; index < items.length; index += BATCH_SIZE) {
    const chunk = items.slice(index, index + BATCH_SIZE)
    await Promise.all(chunk.map(handler))
  }
}

exports.main = async function (event) {
  const wxContext = cloud.getWXContext()
  const payload = event && event.payload ? event.payload : {}
  const bank = payload.bank || {}
  const questions = payload.questions || []
  const now = Date.now()
  const bankId = payload.bankId || bank.id || ('bank_' + now)

  const bankQuery = await banksCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).limit(1).get()

  const bankData = {
    bankId: bankId,
    name: bank.name || '未命名题库',
    description: bank.description || '',
    questionCount: questions.length,
    updatedAt: now,
    ownerOpenId: wxContext.OPENID,
    creatorOpenId: wxContext.OPENID,
    sourceType: bank.sourceType || 'user',
    category: bank.category || '',
    categoryName: bank.categoryName || '',
    importMode: bank.importMode || '',
    aiCompletionStatus: bank.aiCompletionStatus || '',
    aiCompletionMissingCount: Number(bank.aiCompletionMissingCount) || 0,
    aiCompletionUpdatedAt: bank.aiCompletionUpdatedAt || 0,
    aiCompletionCompletedAt: bank.aiCompletionCompletedAt || 0,
    aiCompletionError: bank.aiCompletionError || ''
  }

  if (bankQuery.data && bankQuery.data.length) {
    await banksCollection.doc(bankQuery.data[0]._id).update({
      data: bankData
    })
  } else {
    await banksCollection.add({
      data: Object.assign({}, bankData, {
        createdAt: bank.createdAt || now
      })
    })
  }

  const existedQuestions = await questionsCollection.where({
    ownerOpenId: wxContext.OPENID,
    bankId: bankId
  }).get()

  await runInBatches(existedQuestions.data || [], function (item) {
    return questionsCollection.doc(item._id).remove()
  })

  const questionDocs = questions.map(function (question, index) {
    return normalizeQuestionRecord(question, bankId, wxContext.OPENID, now, index)
  })

  await runInBatches(questionDocs, function (item) {
    return questionsCollection.add({
      data: item
    })
  })

  const banks = await listBanks(wxContext.OPENID)
  const currentBank = banks.find(function (item) {
    return item.id === bankId
  }) || {
    id: bankId,
    name: bankData.name,
    description: bankData.description,
    questionCount: questions.length,
    createdAt: bank.createdAt || now,
    updatedAt: now,
    ownerOpenId: wxContext.OPENID,
    creatorOpenId: wxContext.OPENID,
    sourceType: bank.sourceType || 'user',
    category: bank.category || '',
    categoryName: bank.categoryName || '',
    importMode: bank.importMode || '',
    aiCompletionStatus: bank.aiCompletionStatus || '',
    aiCompletionMissingCount: Number(bank.aiCompletionMissingCount) || 0,
    aiCompletionUpdatedAt: bank.aiCompletionUpdatedAt || 0,
    aiCompletionCompletedAt: bank.aiCompletionCompletedAt || 0,
    aiCompletionError: bank.aiCompletionError || ''
  }

  return {
    bankId: bankId,
    bank: currentBank,
    banks: banks,
    questions: questionDocs.map(mapQuestionDocToClient).sort(function (left, right) {
      return left.sort - right.sort
    }),
    replaceBankQuestions: true
  }
}
