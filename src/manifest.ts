import fs from 'fs-extra'
import type { Manifest } from 'webextension-polyfill'

import { isDev, port } from '../scripts/utils'

// 生成manifest配置文件
export async function getManifest() {
  const pkg = await fs.readJson('package.json')

  const manifest: Manifest.WebExtensionManifest = {
    manifest_version: 3,
    name: pkg.displayName || pkg.name,
    version: pkg.version,
    description: pkg.description,
    action: {
      default_icon: {
        16: './assets/logo-16.png',
        48: './assets/logo-48.png',
        128: './assets/logo-128.png',
      },
      default_popup: './dist/popup/index.html',
      default_title: 'FullShot · 整页截图转 PDF',
    },
    icons: {
      16: './assets/logo-16.png',
      48: './assets/logo-48.png',
      128: './assets/logo-128.png',
    },
    // 按需声明权限。常用权限说明：
    // - storage: 扩展本地/同步存储
    // - tabs: 标签页查询与操作
    // - activeTab: 当前激活标签页的临时权限
    // - scripting: 动态注入脚本
    permissions: [
      'tabs',
      'storage',
      'activeTab',
      'scripting',
      'contextMenus',
      'unlimitedStorage',
    ],
    // captureVisibleTab / 动态注入 content script 需要页面访问权限
    host_permissions: ['<all_urls>'],
    background: {
      service_worker: './dist/background/index.js',
      type: 'module',
    },
    // 内容脚本示例：按需修改 matches 与 js 路径
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['./dist/content-scripts/index.js'],
        run_at: 'document_idle',
      },
    ],
    content_security_policy: {
      extension_pages: isDev
        ? // 开发模式下，允许加载本地开发服务器脚本以方便调试
          `script-src 'self' http://localhost:${port}; object-src 'self'`
        : "script-src 'self'; object-src 'self'",
    },
    web_accessible_resources: [
      {
        resources: ['assets/*'],
        // 仅允许扩展自身页面访问资源，防止外部网站指纹识别
        matches: ['chrome-extension://*/*'],
      },
    ],
  }

  return manifest
}
