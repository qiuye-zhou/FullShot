/* global chrome */
/**
 * Background Service Worker
 *
 * 职责：
 * 1. 注册右键菜单「整页截图并生成 PDF」
 * 2. 转发 content script 的 captureVisibleTab 截图请求
 * 3. 展示截图进度角标，完成后打开预览编辑页
 */

const MENU_ID = 'fullshot-page-pdf'
const ERROR_KEY = 'fullshot:error'
const LAST_JOB_KEY = 'fullshot:last-job'
const JOB_PREFIX = 'fullshot:job:'

const DEFAULT_TITLE = 'FullShot · 整页截图转 PDF'

function setBadge(text, color = '#171717') {
  chrome.action.setBadgeBackgroundColor({ color })
  chrome.action.setBadgeText({ text })
}

function clearBadge() {
  chrome.action.setBadgeText({ text: '' })
  chrome.action.setTitle({ title: DEFAULT_TITLE })
}

function isRestrictedUrl(url = '') {
  return (
    /^(chrome|edge|about|devtools|chrome-extension|view-source):/i.test(url) ||
    /^https?:\/\/chromewebstore\.google\.com\//i.test(url) ||
    /^https?:\/\/chrome\.google\.com\/webstore/i.test(url)
  )
}

async function fail(message) {
  clearBadge()
  setBadge('!', '#525252')
  await chrome.storage.local.set({
    [ERROR_KEY]: { message, time: Date.now() },
  })
  console.warn('[fullshot] error:', message)
}

async function ensureContentScript(tabId) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'fullshot:ping' })
    if (res?.ok) return
  } catch {
    // content script 尚未注入，继续尝试注入
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['dist/content-scripts/index.js'],
  })
  await new Promise((resolve) => setTimeout(resolve, 80))

  const res = await chrome.tabs.sendMessage(tabId, { type: 'fullshot:ping' })
  if (!res?.ok) throw new Error('无法注入截图脚本，请刷新页面后重试')
}

async function startCapture(tab) {
  if (!tab?.id) return
  if (isRestrictedUrl(tab.url)) {
    await fail('当前页面不支持截图（浏览器内部页面或扩展商店）')
    return
  }

  await chrome.storage.local.remove(ERROR_KEY)
  setBadge('···')

  try {
    if (typeof tab.windowId === 'number') {
      await chrome.windows
        .update(tab.windowId, { focused: true })
        .catch(() => undefined)
    }
    await ensureContentScript(tab.id)
    const res = await chrome.tabs.sendMessage(tab.id, {
      type: 'fullshot:start',
    })
    if (res?.ok === false) throw new Error(res.error || '启动截图失败')
  } catch (err) {
    await fail(err?.message || String(err))
  }
}

async function openViewer(jobId) {
  const url = chrome.runtime.getURL(
    `dist/viewer/index.html?job=${encodeURIComponent(jobId)}`,
  )
  await chrome.tabs.create({ url })
}

/**
 * 处理来自 popup / content script 的消息。
 * 统一返回 Promise，由监听器负责 sendResponse。
 */
async function handleMessage(message, sender) {
  switch (message?.type) {
    case 'fullshot:capture-visible': {
      const windowId = sender.tab?.windowId
      if (typeof windowId !== 'number') {
        return { error: '无法获取窗口信息，请重试' }
      }
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          chrome.tabs.captureVisibleTab(
            windowId,
            { format: 'jpeg', quality: 92 },
            (result) => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message))
              } else {
                resolve(result)
              }
            },
          )
        })
        return { dataUrl }
      } catch (err) {
        return { error: err?.message || '截图失败' }
      }
    }

    case 'fullshot:progress': {
      const percent = Math.max(0, Math.min(99, Math.round(message.percent)))
      setBadge(`${percent}%`)
      chrome.action.setTitle({
        title: `${DEFAULT_TITLE} · ${message.text || '截图中'} ${percent}%`,
      })
      return { ok: true }
    }

    case 'fullshot:done': {
      clearBadge()
      await openViewer(message.jobId)
      return { ok: true }
    }

    case 'fullshot:cancelled': {
      clearBadge()
      return { ok: true }
    }

    case 'fullshot:error': {
      await fail(message.message || '截图失败')
      return { ok: false, error: message.message }
    }

    case 'fullshot:start': {
      if (message.tabId) {
        const tab = await chrome.tabs.get(message.tabId)
        await startCapture(tab)
      } else {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        })
        await startCapture(tab)
      }
      return { ok: true }
    }

    case 'fullshot:open-last': {
      const store = await chrome.storage.local.get(LAST_JOB_KEY)
      const last = store[LAST_JOB_KEY]
      if (!last?.id) return { ok: false, error: '暂无截图记录' }
      await openViewer(last.id)
      return { ok: true }
    }

    case 'fullshot:open-job': {
      const jobId = typeof message.jobId === 'string' ? message.jobId : ''
      if (!jobId) return { ok: false, error: '无效的截图记录' }

      const key = JOB_PREFIX + jobId
      const store = await chrome.storage.local.get(key)
      if (!store[key]) {
        return { ok: false, error: '该截图数据已被清理，请重新截图' }
      }
      await openViewer(jobId)
      return { ok: true }
    }

    default:
      return { ok: false, error: '未知消息类型' }
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((err) =>
      sendResponse({ ok: false, error: err?.message || String(err) }),
    )
  return true
})

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: '整页截图并生成 PDF',
      contexts: ['page', 'selection', 'image', 'link'],
    })
  })
  clearBadge()
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) {
    startCapture(tab)
  }
})
