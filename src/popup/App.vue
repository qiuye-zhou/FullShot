<script setup lang="ts">
import { onMounted, ref } from 'vue'
import logoMark from '@/assets/logo-mark.svg'
import { useGlobalStore } from './store/modules/global'

interface StoredError {
  message: string
  time: number
}

interface HistoryEntry {
  id: string
  title?: string
  url?: string
  createdAt: number
}

interface LastJob {
  id?: string
  title?: string
  createdAt?: number
}

const HISTORY_KEY = 'fullshot:history'
const HISTORY_LIMIT_KEY = 'fullshot:history-limit'
const DEFAULT_HISTORY_LIMIT = 5
const MAX_HISTORY_LIMIT = 20

const globalStore = useGlobalStore()

const errorMessage = ref('')
const jobTitle = ref('')
const busy = ref(false)
const notice = ref('')
const history = ref<HistoryEntry[]>([])
const historyOpen = ref(false)
const historyLimit = ref(DEFAULT_HISTORY_LIMIT)

onMounted(async () => {
  try {
    const all = (await browser.storage.local.get([
      'fullshot:error',
      'fullshot:last-job',
      HISTORY_KEY,
      HISTORY_LIMIT_KEY,
    ])) as Record<string, unknown>
    const error = all['fullshot:error'] as StoredError | undefined
    if (error?.message) errorMessage.value = error.message

    const last = all['fullshot:last-job'] as LastJob | undefined
    if (last?.id) jobTitle.value = last.title || '未命名页面'

    const storedHistory = all[HISTORY_KEY]
    if (Array.isArray(storedHistory)) {
      history.value = storedHistory as HistoryEntry[]
    }

    // 旧版本只保存了上一条记录，这里补进历史列表
    if (!history.value.length && last?.id) {
      history.value = [
        {
          id: last.id,
          title: last.title || '未命名页面',
          createdAt: last.createdAt || 0,
        },
      ]
      await browser.storage.local.set({ [HISTORY_KEY]: history.value })
    }

    const storedLimit = Number(all[HISTORY_LIMIT_KEY])
    if (Number.isFinite(storedLimit) && storedLimit >= 1) {
      historyLimit.value = Math.min(MAX_HISTORY_LIMIT, Math.floor(storedLimit))
    }
  } catch (err) {
    console.error(err)
  }
})

async function startCapture() {
  if (busy.value) return
  busy.value = true
  notice.value = '正在启动截图，请保持页面在前台…'
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:start',
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '启动失败，请刷新页面后重试'
    } else {
      notice.value = '截图进行中，完成后会自动打开预览页'
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '启动失败'
  } finally {
    busy.value = false
  }
}

async function openLast() {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-last',
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '暂无截图记录'
    } else {
      window.close()
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '打开失败'
  }
}

async function openJob(item: HistoryEntry) {
  try {
    const res = (await browser.runtime.sendMessage({
      type: 'fullshot:open-job',
      jobId: item.id,
    })) as { ok?: boolean; error?: string } | undefined
    if (res && res.ok === false) {
      notice.value = res.error || '该截图数据已被清理，请重新截图'
    } else {
      window.close()
    }
  } catch (err) {
    notice.value = (err as Error)?.message || '打开失败'
  }
}

async function updateHistoryLimit() {
  const raw = Math.floor(Number(historyLimit.value))
  const limit =
    Number.isFinite(raw) && raw >= 1
      ? Math.min(MAX_HISTORY_LIMIT, raw)
      : DEFAULT_HISTORY_LIMIT
  historyLimit.value = limit

  try {
    await browser.storage.local.set({ [HISTORY_LIMIT_KEY]: limit })
    if (history.value.length <= limit) return

    const removed = history.value.slice(limit)
    history.value = history.value.slice(0, limit)
    await browser.storage.local.set({ [HISTORY_KEY]: history.value })
    await browser.storage.local.remove(
      removed.map((item) => `fullshot:job:${item.id}`),
    )
  } catch (err) {
    console.error(err)
  }
}

function formatTime(timestamp: number): string {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const isToday = date.toDateString() === new Date().toDateString()
  return isToday
    ? `今天 ${time}`
    : `${date.getMonth() + 1}-${pad(date.getDate())} ${time}`
}
</script>

<template>
  <div class="w-80 bg-white text-neutral-900">
    <div class="flex items-center gap-3 px-4 pt-4">
      <img :src="logoMark" alt="FullShot" class="h-9 w-9 shrink-0" />
      <div>
        <h1 class="text-sm font-semibold leading-tight">FullShot</h1>
        <p class="text-[11px] text-neutral-400">
          整页截图 → 预览编辑 → 导出 PDF
        </p>
      </div>
    </div>

    <div class="px-4 pt-4">
      <button
        type="button"
        class="w-full rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="busy"
        @click="startCapture"
      >
        {{ busy ? '正在启动…' : '开始整页截图' }}
      </button>

      <button
        type="button"
        class="mt-2 w-full rounded-xl border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-600 transition hover:border-neutral-300 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
        :disabled="!jobTitle"
        @click="openLast"
      >
        {{ jobTitle ? `打开上次预览 · ${jobTitle}` : '暂无上次截图' }}
      </button>

      <div class="mt-2 rounded-xl border border-neutral-200">
        <button
          type="button"
          class="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-neutral-600 transition hover:bg-neutral-50"
          :aria-expanded="historyOpen"
          @click="historyOpen = !historyOpen"
        >
          <svg
            viewBox="0 0 24 24"
            class="h-3.5 w-3.5 text-neutral-400"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          最近记录
          <span
            v-if="history.length"
            class="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-500"
          >
            {{ history.length }}
          </span>
          <svg
            viewBox="0 0 24 24"
            class="ml-auto h-3.5 w-3.5 text-neutral-400 transition"
            :class="historyOpen ? 'rotate-180' : ''"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <div
          v-if="historyOpen"
          class="border-t border-neutral-100 px-2 pt-1.5 pb-2"
        >
          <div
            class="flex items-center justify-between px-1 pb-1 text-[10px] text-neutral-400"
          >
            <span>最多保留</span>
            <label class="flex items-center gap-1">
              <input
                v-model.number="historyLimit"
                type="number"
                min="1"
                :max="MAX_HISTORY_LIMIT"
                step="1"
                class="w-10 rounded-md border border-neutral-200 bg-white px-1 py-0.5 text-center text-[10px] text-neutral-600 outline-none focus:border-neutral-900"
                @change="updateHistoryLimit"
              />
              <span>条</span>
            </label>
          </div>

          <ul
            v-if="history.length"
            class="max-h-40 space-y-0.5 overflow-y-auto"
          >
            <li v-for="item in history" :key="item.id">
              <button
                type="button"
                class="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-neutral-100"
                @click="openJob(item)"
              >
                <span
                  class="w-full truncate text-[11px] font-medium text-neutral-700"
                >
                  {{ item.title || '未命名页面' }}
                </span>
                <span class="text-[10px] text-neutral-400">
                  {{ formatTime(item.createdAt) }}
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="px-1 pt-2 pb-1 text-[11px] text-neutral-400">
            暂无历史记录，截图完成后会显示在这里
          </p>
        </div>
      </div>

      <p
        v-if="notice"
        class="mt-3 rounded-lg bg-neutral-100 px-3 py-2 text-[11px] leading-relaxed text-neutral-700"
      >
        {{ notice }}
      </p>

      <p
        v-if="errorMessage"
        class="mt-3 rounded-lg bg-neutral-100 px-3 py-2 text-[11px] leading-relaxed text-neutral-900"
      >
        上次失败：{{ errorMessage }}
      </p>
    </div>

    <div class="mt-4 border-t border-neutral-100 px-4 py-3">
      <ul class="space-y-1.5 text-[11px] leading-relaxed text-neutral-500">
        <li>· 自动滚动加载懒加载图片，再逐屏拼接</li>
        <li>· 自动隐藏固定悬浮头部，避免重复出现</li>
        <li>· 也可在网页上右键 → 整页截图并生成 PDF</li>
      </ul>
      <p class="mt-2 text-[10px] text-neutral-300">
        v{{ globalStore.appVersion }}
      </p>
    </div>
  </div>
</template>
