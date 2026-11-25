<script setup lang="ts">
import { computed } from 'vue'
import { PAGE_SIZES, type PageSizeKey, type Settings } from '../types'

const props = defineProps<{
  settings: Settings
  pageCount: number
  removedCount: number
  building: boolean
}>()

const emit = defineEmits<{ 'reset-pages': [] }>()

const settings = props.settings
const sizeKeys = Object.keys(PAGE_SIZES) as PageSizeKey[]
const dpiOptions = [150, 200, 300]
const isEdited = computed(() => props.removedCount > 0)
</script>

<template>
  <aside
    class="w-[320px] shrink-0 overflow-y-auto border-r border-neutral-200 bg-white"
  >
    <div class="space-y-7 p-5">
      <section class="space-y-3">
        <h2
          class="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase"
        >
          页面
        </h2>

        <label class="block">
          <span class="mb-1.5 block text-xs text-neutral-500">纸张尺寸</span>
          <select
            v-model="settings.size"
            class="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-800 outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-200"
          >
            <option v-for="key in sizeKeys" :key="key" :value="key">
              {{ PAGE_SIZES[key].label }}
            </option>
          </select>
        </label>

        <div>
          <span class="mb-1.5 block text-xs text-neutral-500">方向</span>
          <div class="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1">
            <button
              type="button"
              class="rounded-md py-1.5 text-xs font-medium transition"
              :class="
                settings.orientation === 'portrait'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700'
              "
              @click="settings.orientation = 'portrait'"
            >
              纵向
            </button>
            <button
              type="button"
              class="rounded-md py-1.5 text-xs font-medium transition"
              :class="
                settings.orientation === 'landscape'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700'
              "
              @click="settings.orientation = 'landscape'"
            >
              横向
            </button>
          </div>
        </div>

        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs">
            <span class="text-neutral-500">页边距</span>
            <span class="font-medium text-neutral-700"
              >{{ settings.margin }} mm</span
            >
          </div>
          <input
            v-model.number="settings.margin"
            type="range"
            min="0"
            max="30"
            step="1"
            class="w-full accent-neutral-900"
          />
        </div>
      </section>

      <section class="space-y-3">
        <h2
          class="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase"
        >
          输出质量
        </h2>

        <div>
          <span class="mb-1.5 block text-xs text-neutral-500">清晰度</span>
          <div class="grid grid-cols-3 gap-1 rounded-lg bg-neutral-100 p-1">
            <button
              v-for="dpi in dpiOptions"
              :key="dpi"
              type="button"
              class="rounded-md py-1.5 text-xs font-medium transition"
              :class="
                settings.dpi === dpi
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700'
              "
              @click="settings.dpi = dpi"
            >
              {{ dpi }}
            </button>
          </div>
          <p class="mt-1.5 text-[11px] text-neutral-400">
            {{ settings.dpi }} DPI · 数值越高越清晰、文件越大
          </p>
        </div>

        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs">
            <span class="text-neutral-500">JPEG 质量</span>
            <span class="font-medium text-neutral-700">
              {{ Math.round(settings.quality * 100) }}%
            </span>
          </div>
          <input
            v-model.number="settings.quality"
            type="range"
            min="0.6"
            max="0.98"
            step="0.01"
            class="w-full accent-neutral-900"
          />
        </div>
      </section>

      <section class="space-y-3">
        <h2
          class="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase"
        >
          页眉页脚
        </h2>

        <label class="flex cursor-pointer items-center justify-between">
          <span class="text-xs text-neutral-600">页眉（标题 / 日期）</span>
          <button
            type="button"
            role="switch"
            :aria-checked="settings.header"
            class="relative h-5 w-9 rounded-full transition"
            :class="settings.header ? 'bg-neutral-900' : 'bg-neutral-300'"
            @click="settings.header = !settings.header"
          >
            <span
              class="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
              :class="settings.header ? 'left-[18px]' : 'left-0.5'"
            />
          </button>
        </label>

        <label class="flex cursor-pointer items-center justify-between">
          <span class="text-xs text-neutral-600">页脚（网址 / 页码）</span>
          <button
            type="button"
            role="switch"
            :aria-checked="settings.footer"
            class="relative h-5 w-9 rounded-full transition"
            :class="settings.footer ? 'bg-neutral-900' : 'bg-neutral-300'"
            @click="settings.footer = !settings.footer"
          >
            <span
              class="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
              :class="settings.footer ? 'left-[18px]' : 'left-0.5'"
            />
          </button>
        </label>
      </section>

      <section class="space-y-2 border-t border-neutral-100 pt-5">
        <div class="flex items-center justify-between text-xs">
          <span class="text-neutral-500">分页结果</span>
          <span class="font-medium text-neutral-700">
            {{ pageCount - removedCount }} 页
          </span>
        </div>
        <button
          type="button"
          class="w-full rounded-lg border border-neutral-200 py-2 text-xs text-neutral-600 transition hover:border-neutral-300 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="!isEdited"
          @click="emit('reset-pages')"
        >
          恢复被删除的页面
        </button>
        <p class="pt-1 text-[11px] leading-relaxed text-neutral-400">
          修改纸张、方向或页边距会重新分页，并重置页面上的旋转 / 删除操作。
        </p>
      </section>

      <p
        v-if="building"
        class="rounded-lg bg-neutral-100 px-3 py-2 text-[11px] text-neutral-900"
      >
        正在重新生成预览…
      </p>
    </div>
  </aside>
</template>
