/* global chrome */
/**
 * FullShot Content Script
 *
 * 整页截图流程：
 * 1. 预滚动到底部，触发懒加载图片，等待图片/字体就绪
 * 2. 逐屏滚动，通过 background 调用 captureVisibleTab 截取每一屏
 * 3. 第一屏之后隐藏 position:fixed / sticky 元素，避免重复出现
 * 4. 把分屏截图存入 chrome.storage.local，由预览页拼接分页并生成 PDF
 */

const JOB_PREFIX = 'fullshot:job:'
const LAST_JOB_KEY = 'fullshot:last-job'
const HISTORY_KEY = 'fullshot:history'
const HISTORY_LIMIT_KEY = 'fullshot:history-limit'
const DEFAULT_HISTORY_LIMIT = 5
const MAX_CAPTURE_CSS_HEIGHT = 24000
const MAX_TILES = 80
const CAPTURE_INTERVAL = 520
const TILE_OVERLAP = 2

if (globalThis.__fullshotMessageListener) {
  try {
    chrome.runtime.onMessage.removeListener(
      globalThis.__fullshotMessageListener,
    )
  } catch {
    // 旧监听器已失效
  }
}

function onRuntimeMessage(message, _sender, sendResponse) {
  if (message?.type === 'fullshot:ping') {
    sendResponse({ ok: true })
    return false
  }
  if (message?.type === 'fullshot:start') {
    if (globalThis.__fullshotRunning) {
      sendResponse({ ok: false, error: '正在截图中，请稍候' })
      return false
    }
    sendResponse({ ok: true })
    runCapture()
    return false
  }
  return false
}

globalThis.__fullshotMessageListener = onRuntimeMessage
chrome.runtime.onMessage.addListener(onRuntimeMessage)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function nextFrame(count = 1) {
  return new Promise((resolve) => {
    let left = count
    const step = () => {
      if (--left <= 0) resolve()
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

function sendMessage(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve({ __error: chrome.runtime.lastError.message })
          return
        }
        resolve(response)
      })
    } catch (err) {
      resolve({ __error: err?.message || String(err) })
    }
  })
}

function getDocHeight() {
  const body = document.body
  const html = document.documentElement
  return Math.max(
    body ? body.scrollHeight : 0,
    body ? body.offsetHeight : 0,
    html.scrollHeight,
    html.offsetHeight,
    html.clientHeight,
  )
}

function createOverlay() {
  const host = document.createElement('div')
  host.setAttribute('data-fullshot-ui', '')
  host.style.cssText =
    'position:fixed;left:0;right:0;bottom:24px;z-index:2147483647;pointer-events:none;'

  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .wrap { display:flex; justify-content:center; }
      .panel {
        pointer-events:auto;
        min-width: 300px;
        max-width: 380px;
        padding: 14px 18px;
        border-radius: 14px;
        background: rgba(23, 23, 23, .94);
        color: #f5f5f5;
        font: 13px/1.45 -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
        box-shadow: 0 12px 32px rgba(0,0,0,.28);
        backdrop-filter: blur(6px);
      }
      .row { display:flex; align-items:center; gap:10px; }
      .dot {
        width: 8px; height: 8px; border-radius: 50%;
        background: #d4d4d4; box-shadow: 0 0 0 4px rgba(212,212,212,.16);
        flex: none;
      }
      .title { font-weight: 600; letter-spacing: .2px; }
      .percent { margin-left:auto; font-variant-numeric: tabular-nums; color:#e5e5e5; }
      .desc { margin-top: 8px; color:#d4d4d4; font-size:12px; min-height:17px; }
      .track {
        margin-top: 10px; height: 6px; border-radius: 999px;
        background: rgba(255,255,255,.14); overflow:hidden;
      }
      .bar {
        height: 100%; width: 0%; border-radius: inherit;
        background: linear-gradient(90deg,#fafafa,#a3a3a3);
        transition: width .18s ease;
      }
      .foot { margin-top: 10px; display:flex; align-items:center; }
      .hint { font-size: 11px; color:#a3a3a3; }
      button {
        margin-left: auto; pointer-events:auto; cursor: pointer;
        border: 1px solid rgba(255,255,255,.18); background: transparent;
        color: #e5e5e5; border-radius: 8px; padding: 4px 10px;
        font: inherit; font-size: 11px;
      }
      button:hover { background: rgba(255,255,255,.08); }
      .error .dot { background:#fafafa; box-shadow: 0 0 0 4px rgba(250,250,250,.22); }
      .error .bar { background:#fafafa; }
    </style>
    <div class="wrap">
      <div class="panel">
        <div class="row">
          <span class="dot"></span>
          <span class="title">正在截取整页</span>
          <span class="percent">0%</span>
        </div>
        <div class="desc">准备页面…</div>
        <div class="track"><div class="bar"></div></div>
        <div class="foot">
          <span class="hint">请保持页面在前台，按 Esc 取消</span>
          <button type="button">取消</button>
        </div>
      </div>
    </div>
  `

  const panel = root.querySelector('.panel')
  const percentEl = root.querySelector('.percent')
  const descEl = root.querySelector('.desc')
  const barEl = root.querySelector('.bar')
  const buttonEl = root.querySelector('button')

  document.documentElement.appendChild(host)

  return {
    el: host,
    setProgress(percent, text) {
      const value = Math.max(0, Math.min(100, Math.round(percent)))
      percentEl.textContent = `${value}%`
      barEl.style.width = `${value}%`
      if (text) descEl.textContent = text
    },
    showError(message) {
      panel.classList.add('error')
      root.querySelector('.title').textContent = '截图失败'
      descEl.textContent = message
      percentEl.textContent = ''
      buttonEl.textContent = '关闭'
    },
    hide() {
      host.style.visibility = 'hidden'
    },
    show() {
      host.style.visibility = 'visible'
    },
    remove() {
      host.remove()
    },
    onCancel(handler) {
      buttonEl.addEventListener('click', handler)
    },
  }
}

function collectFixedElements() {
  const result = []
  const viewportArea = window.innerWidth * window.innerHeight
  const nodes = document.body ? document.body.querySelectorAll('*') : []

  for (const el of nodes) {
    if (!(el instanceof HTMLElement)) continue
    if (
      el.closest('[data-fullshot-ui]') ||
      el.hasAttribute('data-fullshot-keep')
    ) {
      continue
    }
    const style = getComputedStyle(el)
    if (style.position !== 'fixed' && style.position !== 'sticky') continue
    if (style.display === 'none' || style.visibility === 'hidden') continue
    if (Number(style.opacity) === 0) continue

    const rect = el.getBoundingClientRect()
    if (rect.width < 4 || rect.height < 4) continue
    // 面积过大的固定层通常是页面主体/全屏遮罩，隐藏它会丢失内容
    if (rect.width * rect.height > viewportArea * 0.6) continue

    result.push({
      el,
      visibility: el.style.getPropertyValue('visibility'),
      priority: el.style.getPropertyPriority('visibility'),
    })
  }

  return result
}

function hideFixedElements(list) {
  for (const item of list) {
    item.el.style.setProperty('visibility', 'hidden', 'important')
  }
}

function restoreFixedElements(list) {
  for (const item of list) {
    if (item.visibility) {
      item.el.style.setProperty('visibility', item.visibility, item.priority)
    } else {
      item.el.style.removeProperty('visibility')
    }
  }
}

function waitForImages(timeout = 3500) {
  const pending = Array.from(document.images).filter((img) => !img.complete)
  if (pending.length === 0) return Promise.resolve()

  const waits = pending.map(
    (img) =>
      new Promise((resolve) => {
        const done = () => resolve()
        img.addEventListener('load', done, { once: true })
        img.addEventListener('error', done, { once: true })
      }),
  )

  return Promise.race([
    Promise.all(waits),
    new Promise((resolve) => setTimeout(resolve, timeout)),
  ])
}

async function preloadPage(overlay, isCancelled, savedY) {
  const stepSize = Math.max(200, Math.floor(window.innerHeight * 0.85))
  const maxScrollY = () =>
    Math.max(
      0,
      Math.min(getDocHeight(), MAX_CAPTURE_CSS_HEIGHT + window.innerHeight) -
        window.innerHeight,
    )
  let y = 0
  let guard = 0

  while (guard++ < 200) {
    if (isCancelled()) return
    const limit = maxScrollY()
    y = Math.min(y + stepSize, limit)
    window.scrollTo(0, y)
    await nextFrame()
    await sleep(90)

    if (y >= limit) {
      // 底部可能存在懒加载撑开的高度，稍等再确认
      await sleep(260)
      if (y >= maxScrollY()) break
    }

    const percent = 5 + Math.min(20, Math.round((y / Math.max(1, limit)) * 20))
    overlay.setProgress(percent, '预加载页面内容…')
  }

  await waitForImages()
  if (document.fonts?.ready) {
    await Promise.race([document.fonts.ready, sleep(1500)])
  }

  window.scrollTo(0, savedY)
  await nextFrame()
  await sleep(180)
}

async function captureVisibleWithRetry(lastCaptureAt) {
  let lastError = ''

  for (let attempt = 0; attempt < 6; attempt++) {
    if (document.visibilityState !== 'visible') {
      throw new Error('截图过程中标签页被切换，请保持页面在前台后重试')
    }

    const wait = CAPTURE_INTERVAL - (Date.now() - lastCaptureAt)
    if (wait > 0) await sleep(wait)

    const res = await sendMessage({ type: 'fullshot:capture-visible' })
    if (res?.dataUrl) return { dataUrl: res.dataUrl, at: Date.now() }

    lastError = res?.error || res?.__error || '截图失败'
    if (/MAX_CAPTURE|rate|quota|too many/i.test(lastError)) {
      await sleep(700)
      continue
    }
    throw new Error(lastError)
  }

  throw new Error(lastError || '截图频率受限，请稍后重试')
}

async function saveJob(job) {
  const stored = await chrome.storage.local.get([
    LAST_JOB_KEY,
    HISTORY_KEY,
    HISTORY_LIMIT_KEY,
  ])
  const rawLimit = Number(stored[HISTORY_LIMIT_KEY])
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(50, Math.floor(rawLimit))
      : DEFAULT_HISTORY_LIMIT

  const previous = Array.isArray(stored[HISTORY_KEY]) ? stored[HISTORY_KEY] : []
  const entry = {
    id: job.id,
    title: job.title,
    url: job.url,
    createdAt: job.createdAt,
  }

  // 新记录排在最前，按 id 去重
  const seen = new Set()
  const sorted = []
  for (const item of [entry, ...previous]) {
    if (!item?.id || seen.has(item.id)) continue
    seen.add(item.id)
    sorted.push(item)
  }

  // 从旧版本升级时，把仅保留的“上一条”并入历史
  const last = stored[LAST_JOB_KEY]
  if (!previous.length && last?.id && !seen.has(last.id)) {
    sorted.push(last)
  }

  const history = sorted.slice(0, limit)
  const removed = sorted.slice(limit)

  await chrome.storage.local.set({
    [JOB_PREFIX + job.id]: job,
    [HISTORY_KEY]: history,
    [LAST_JOB_KEY]: {
      id: job.id,
      title: job.title,
      createdAt: job.createdAt,
    },
  })

  // 只保留最近 limit 条，超出部分连同截图数据一起清理
  if (removed.length) {
    await chrome.storage.local.remove(
      removed.map((item) => JOB_PREFIX + item.id),
    )
  }
}

async function runCapture() {
  if (globalThis.__fullshotRunning) return
  globalThis.__fullshotRunning = true

  let cancelled = false
  const isCancelled = () => cancelled
  const overlay = createOverlay()
  overlay.onCancel(() => {
    cancelled = true
    overlay.setProgress(0, '正在取消…')
  })

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      cancelled = true
      overlay.setProgress(0, '正在取消…')
    }
  }
  window.addEventListener('keydown', onKeyDown, true)

  const savedX = window.scrollX
  const savedY = window.scrollY
  const htmlStyle = document.documentElement.style
  const savedScrollBehavior = htmlStyle.getPropertyValue('scroll-behavior')
  const savedScrollPriority = htmlStyle.getPropertyPriority('scroll-behavior')
  const fixedElements = []
  let fixedHidden = false

  const cleanup = async () => {
    try {
      window.removeEventListener('keydown', onKeyDown, true)
      if (fixedHidden) restoreFixedElements(fixedElements)
      if (savedScrollBehavior) {
        htmlStyle.setProperty(
          'scroll-behavior',
          savedScrollBehavior,
          savedScrollPriority,
        )
      } else {
        htmlStyle.removeProperty('scroll-behavior')
      }
      window.scrollTo(savedX, savedY)
    } finally {
      overlay.remove()
      globalThis.__fullshotRunning = false
    }
    await sleep(60)
  }

  try {
    htmlStyle.setProperty('scroll-behavior', 'auto', 'important')
    window.scrollTo(0, 0)
    await nextFrame(2)

    overlay.setProgress(2, '准备页面…')

    await preloadPage(overlay, isCancelled, 0)
    if (cancelled) throw new Error('__cancelled__')

    window.scrollTo(0, 0)
    await nextFrame(2)
    await sleep(150)

    // 预加载完成后再收集固定元素，避免遗漏懒加载出来的悬浮组件
    fixedElements.push(...collectFixedElements())

    const docHeight = Math.min(getDocHeight(), MAX_CAPTURE_CSS_HEIGHT)
    const viewportH = window.innerHeight
    const maxScroll = Math.max(0, getDocHeight() - viewportH)
    const tiles = []
    let y = 0
    let lastActualY = -1
    let lastCaptureAt = 0

    while (tiles.length < MAX_TILES) {
      if (cancelled) throw new Error('__cancelled__')

      window.scrollTo(0, Math.min(y, maxScroll))
      await nextFrame()
      await sleep(140)

      const actualY = Math.round(window.scrollY)

      if (tiles.length > 0) {
        if (actualY <= lastActualY && actualY < maxScroll - 1) break
        if (!fixedHidden) {
          hideFixedElements(fixedElements)
          fixedHidden = true
          await nextFrame(2)
        }
      }

      overlay.hide()
      await nextFrame()
      let shot
      try {
        shot = await captureVisibleWithRetry(lastCaptureAt)
      } finally {
        overlay.show()
      }
      lastCaptureAt = shot.at

      tiles.push({
        dataUrl: shot.dataUrl,
        cssY: actualY,
        cssH: viewportH,
        cssWidth: Math.max(document.documentElement.clientWidth, 1),
        captureCssWidth: window.innerWidth,
      })

      lastActualY = actualY

      const effectiveMax = Math.max(
        1,
        Math.min(maxScroll, docHeight - viewportH),
      )
      const percent =
        30 + Math.round((Math.min(actualY, effectiveMax) / effectiveMax) * 55)
      overlay.setProgress(
        percent,
        `已截取 ${tiles.length} 屏 · 共 ${Math.max(1, Math.ceil(docHeight / viewportH))} 屏`,
      )

      if (actualY >= maxScroll - 1) break
      y = actualY + viewportH - TILE_OVERLAP
      if (y >= docHeight - 1) break
    }

    if (cancelled) throw new Error('__cancelled__')
    if (tiles.length === 0) throw new Error('未能截取到页面内容')

    overlay.setProgress(92, '正在保存截图…')

    const job = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      url: location.href,
      title: document.title || location.hostname || '页面截图',
      createdAt: Date.now(),
      tiles,
      viewportCssWidth: window.innerWidth,
      viewportCssHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
    }

    await saveJob(job)
    await cleanup()

    sendMessage({ type: 'fullshot:done', jobId: job.id })
  } catch (err) {
    const message = err?.message || String(err)

    if (message === '__cancelled__') {
      await cleanup()
      sendMessage({ type: 'fullshot:cancelled' })
      return
    }

    overlay.showError(message)
    overlay.show()
    await sleep(2600)
    await cleanup()
    sendMessage({ type: 'fullshot:error', message })
  }
}
