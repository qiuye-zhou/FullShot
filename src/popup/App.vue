<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useGlobalStore } from './store/modules/global'

interface StoredError {
  message: string
  time: number
}

const globalStore = useGlobalStore()

const errorMessage = ref('')
const jobTitle = ref('')
const busy = ref(false)
const notice = ref('')

onMounted(async () => {
  try {
    const all = (await browser.storage.local.get([
      'fullshot:error',
      'fullshot:last-job',
    ])) as Record<string, unknown>
    const error = all['fullshot:error'] as StoredError | undefined
    if (error?.message) errorMessage.value = error.message

    const last = all['fullshot:last-job'] as
      | { id?: string; title?: string }
      | undefined
    if (last?.id) jobTitle.value = last.title || '未命名页面'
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
</script>

<template>
  <div class="w-80 bg-white text-neutral-900">
    <div class="flex items-center gap-3 px-4 pt-4">
      <div
        class="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-900 text-xs font-bold tracking-wide text-white shadow-sm"
      >
        FS
      </div>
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
