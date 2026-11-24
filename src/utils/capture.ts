/**
 * 截图任务的数据结构（content script 写入 chrome.storage.local，预览页读取）
 */

export interface CaptureTile {
  /** 单屏截图的 JPEG dataURL */
  dataUrl: string
  /** 该屏在页面中的滚动位置（CSS px） */
  cssY: number
  /** 单屏高度（CSS px） */
  cssH: number
  /** 页面内容宽度（不含滚动条，CSS px） */
  cssWidth: number
  /** 截图时的视口宽度（含滚动条，CSS px） */
  captureCssWidth: number
}

export interface CaptureJob {
  id: string
  url: string
  title: string
  createdAt: number
  tiles: CaptureTile[]
  viewportCssWidth: number
  viewportCssHeight: number
  dpr: number
}

export const JOB_PREFIX = 'fullshot:job:'
export const ERROR_KEY = 'fullshot:error'

export const jobStorageKey = (id: string) => `${JOB_PREFIX}${id}`
