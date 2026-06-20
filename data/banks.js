const now = Date.now()

const banks = [
  {
    id: 'bank-js',
    name: 'JS基础',
    description: 'JavaScript 核心语法与常见面试题',
    createdAt: now,
    updatedAt: now,
    questionCount: 4,
    questions: [
      {
        id: 'js-q1',
        type: 'single',
        question: '以下哪个关键字用于声明块级作用域变量？',
        options: ['A. var', 'B. let', 'C. function', 'D. this'],
        answer: 'B',
        keywords: [],
        aiEnable: false,
        analysis: 'let 和 const 都具有块级作用域，本题选 let。'
      },
      {
        id: 'js-q2',
        type: 'single',
        question: '数组方法中，哪个会返回一个新数组且不改变原数组？',
        options: ['A. push', 'B. pop', 'C. map', 'D. splice'],
        answer: 'C',
        keywords: [],
        aiEnable: false,
        analysis: 'map 会基于回调结果返回新数组，push/pop/splice 会改变原数组。'
      },
      {
        id: 'js-q3',
        type: 'fill',
        question: '请填写 typeof null 的结果。',
        options: [],
        answer: ['object'],
        keywords: [],
        aiEnable: false,
        analysis: 'typeof null 的结果是 object，这是 JavaScript 的历史遗留行为。'
      },
      {
        id: 'js-q4',
        type: 'essay',
        question: '请简要说明什么是闭包。',
        options: [],
        answer: '',
        keywords: ['函数', '作用域', '外部变量', '引用'],
        aiEnable: false,
        analysis: '闭包通常指函数可以记住并访问其词法作用域中的外部变量。'
      }
    ]
  },
  {
    id: 'bank-miniprogram',
    name: '微信小程序基础',
    description: '微信小程序原生开发基础知识点',
    createdAt: now,
    updatedAt: now,
    questionCount: 4,
    questions: [
      {
        id: 'mp-q1',
        type: 'single',
        question: '一个普通页面通常由哪组文件组成？',
        options: ['A. html/css/js/json', 'B. wxml/wxss/js/json', 'C. vue/js/css/json', 'D. ts/jsx/css/json'],
        answer: 'B',
        keywords: [],
        aiEnable: false,
        analysis: '微信小程序页面通常由 WXML、WXSS、JS、JSON 四类文件组成。'
      },
      {
        id: 'mp-q2',
        type: 'single',
        question: 'WXML 中用于列表渲染的属性是？',
        options: ['A. wx:for', 'B. wx:if', 'C. bindtap', 'D. catchtap'],
        answer: 'A',
        keywords: [],
        aiEnable: false,
        analysis: 'wx:for 用于列表渲染，wx:if 用于条件渲染。'
      },
      {
        id: 'mp-q3',
        type: 'fill',
        question: '请填写同步写入本地缓存的 API 名称。',
        options: [],
        answer: ['wx.setStorageSync', 'setStorageSync'],
        keywords: [],
        aiEnable: false,
        analysis: 'wx.setStorageSync(key, data) 可同步写入本地缓存。'
      },
      {
        id: 'mp-q4',
        type: 'essay',
        question: '请简要说明 onLoad 和 onShow 的区别。',
        options: [],
        answer: '',
        keywords: ['onLoad', '首次', 'onShow', '显示'],
        aiEnable: false,
        analysis: 'onLoad 通常在页面首次加载时触发，onShow 在页面显示或返回前台时触发。'
      }
    ]
  }
]

module.exports = banks
