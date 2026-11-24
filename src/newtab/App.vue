<script setup lang="ts">
import { ref } from 'vue'
import { useGlobalStore } from './store/modules/global'

const globalStore = useGlobalStore()
const isDark = ref(false)

const toggleTheme = () => {
  isDark.value = !isDark.value
}
</script>

<template>
  <div
    class="min-h-screen flex flex-col items-center justify-center bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
    :class="{ dark: isDark }"
  >
    <h1 class="text-3xl font-bold mb-2">New Tab</h1>
    <p class="text-sm text-neutral-500 dark:text-neutral-400">
      v{{ globalStore.appVersion }} · {{ globalStore.buildTime }}
    </p>

    <button
      class="mt-6 px-4 py-2 bg-neutral-200 dark:bg-neutral-700 rounded text-sm"
      @click="toggleTheme"
    >
      切换主题
    </button>
  </div>
</template>
