const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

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
      sourceType: item.sourceType || 'user'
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
    sourceType: bank.sourceType || 'user'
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

  await Promise.all((existedQuestions.data || []).map(function (item) {
    return questionsCollection.doc(item._id).remove()
  }))

  for (let i = 0; i < questions.length; i += 1) {
    const question = questions[i]
    await questionsCollection.add({
      data: {
        questionId: question.id || ('question_' + now + '_' + i),
        bankId: bankId,
        stem: question.title || question.stem || '',
        type: question.type || 'single',
        typeLabel: question.typeLabel || '',
        options: question.options || [],
        answer: question.answer,
        answerText: question.answerText || '',
        analysis: question.analysis || '',
        difficulty: question.difficulty || 'normal',
        tags: question.tags || [],
        sort: question.sort === undefined ? i : question.sort,
        createdAt: question.createdAt || now,
        updatedAt: now,
        ownerOpenId: wxContext.OPENID,
        materialLabel: question.materialLabel || '',
        materialTitle: question.materialTitle || '',
        materialContent: question.materialContent || '',
        blankCount: Number(question.blankCount) || 0,
        answerOrdered: !!question.answerOrdered,
        caseSensitive: !!question.caseSensitive
      }
    })
  }

  const banks = await listBanks(wxContext.OPENID)
  const allQuestions = await listQuestions(wxContext.OPENID, banks.map(function (item) {
    return item.id
  }))

  return {
    bankId: bankId,
    banks: banks,
    questions: allQuestions
  }
}
