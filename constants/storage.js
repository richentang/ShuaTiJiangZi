/**
 * 本地存储 key 常量
 * 统一集中管理，避免各 service 硬编码，方便后续迁移到后端或数据库。
 */
const STORAGE_KEYS = {
  BANKS: 'banks',
  WRONG_BOOK: 'wrongBook',
  HISTORY: 'history',
  SETTINGS: 'settings',
  FAVORITES: 'favorites',
  STUDY_TIME: 'studyTime'
}

/**
 * 默认数据结构
 * 用于 storage 初始化时填充默认值。
 */
const DEFAULT_VALUES = {
  banks: [],
  wrongBook: [],
  history: [],
  settings: {
    darkMode: false,
    autoNext: false,
    showAnalysisImmediately: true
  },
  favorites: [],
  studyTime: {
    totalMinutes: 0,
    todayMinutes: 0,
    lastStudyDate: ''
  }
}

module.exports = {
  STORAGE_KEYS: STORAGE_KEYS,
  DEFAULT_VALUES: DEFAULT_VALUES
}
