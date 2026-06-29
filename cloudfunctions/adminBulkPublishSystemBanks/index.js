const cloud = require('wx-server-sdk')

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const banksCollection = db.collection('question_banks')
const questionsCollection = db.collection('questions')

const DEFAULT_CATEGORY_NAMES = {
  hot: '热门',
  software: '软件工程',
  cs: '计算机科学',
  ai: '人工智能',
  ee: '电子信息'
}

function normalizeText(value) {
  return String(value || '').trim()
}

function normalizeItem(item) {
  const bankId = normalizeText(item && item.bankId)
  const category = normalizeText(item && item.category).toLowerCase()
  const categoryName = normalizeText(item && item.categoryName) || DEFAULT_CATEGORY_NAMES[category] || category

  if (!bankId) {
    throw new Error('BANK_ID_REQUIRED')
  }

  if (!category) {
    throw new Error('CATEGORY_REQUIRED')
  }

  return {
    bankId: bankId,
    category: category,
    categoryName: categoryName
  }
}

async function getAllQuestionsByBank(bankId) {
  const countResult = await questionsCollection.where({
    bankId: bankId
  }).count()
  const total = countResult.total || 0
  const batchSize = 100
  const tasks = []

  for (let offset = 0; offset < total; offset += batchSize) {
    tasks.push(
      questionsCollection.where({
        bankId: bankId
      }).skip(offset).limit(batchSize).get()
    )
  }

  const list = await Promise.all(tasks)
  return list.reduce(function (all, item) {
    return all.concat(item.data || [])
  }, [])
}

async function publishSingleBank(item, options) {
  const now = Date.now()
  const bankResult = await banksCollection.where({
    bankId: item.bankId
  }).limit(1).get()

  if (!bankResult.data || !bankResult.data.length) {
    return {
      bankId: item.bankId,
      success: false,
      error: 'BANK_NOT_FOUND'
    }
  }

  const bankDoc = bankResult.data[0]
  const questionDocs = await getAllQuestionsByBank(item.bankId)
  const creatorOpenId = options.keepCreatorOpenId
    ? (bankDoc.creatorOpenId || bankDoc.ownerOpenId || 'system')
    : 'system'

  if (options.dryRun) {
    return {
      bankId: item.bankId,
      success: true,
      dryRun: true,
      name: bankDoc.name || '',
      category: item.category,
      categoryName: item.categoryName,
      currentOwnerOpenId: bankDoc.ownerOpenId || '',
      nextOwnerOpenId: 'system',
      nextCreatorOpenId: creatorOpenId,
      questionCount: questionDocs.length
    }
  }

  await banksCollection.doc(bankDoc._id).update({
    data: {
      sourceType: 'system',
      ownerOpenId: 'system',
      creatorOpenId: creatorOpenId,
      category: item.category,
      categoryName: item.categoryName,
      updatedAt: now
    }
  })

  await Promise.all(questionDocs.map(function (questionDoc) {
    return questionsCollection.doc(questionDoc._id).update({
      data: {
        ownerOpenId: 'system',
        updatedAt: now
      }
    })
  }))

  return {
    bankId: item.bankId,
    success: true,
    dryRun: false,
    name: bankDoc.name || '',
    category: item.category,
    categoryName: item.categoryName,
    questionCount: questionDocs.length
  }
}

exports.main = async function (event) {
  const payload = event && event.payload ? event.payload : event || {}
  const items = Array.isArray(payload.items) ? payload.items : []
  const dryRun = !!payload.dryRun
  const keepCreatorOpenId = payload.keepCreatorOpenId !== false

  if (!items.length) {
    throw new Error('ITEMS_REQUIRED')
  }

  const normalizedItems = items.map(normalizeItem)
  const results = []

  for (const item of normalizedItems) {
    try {
      const result = await publishSingleBank(item, {
        dryRun: dryRun,
        keepCreatorOpenId: keepCreatorOpenId
      })
      results.push(result)
    } catch (error) {
      results.push({
        bankId: item.bankId,
        success: false,
        error: error && error.message ? error.message : String(error)
      })
    }
  }

  return {
    success: results.every(function (item) {
      return !!item.success
    }),
    dryRun: dryRun,
    total: results.length,
    successCount: results.filter(function (item) {
      return !!item.success
    }).length,
    failCount: results.filter(function (item) {
      return !item.success
    }).length,
    results: results
  }
}
