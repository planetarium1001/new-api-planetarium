/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    // jsdom 默认 url 是 http://localhost:3000；目标机上 3000 正好是本项目的线上实例，
    // 未 mock 的 axios 请求会真的打到它并拿到 401 → 触发 token 刷新失败 → clearAuthentication
    // → 已登录断言在交互后整棵树被卸载（2026-11-30 目标机排障定位）。换一个没人监听的端口。
    environmentOptions: {
      jsdom: { url: 'http://localhost:5173/' },
    },
    server: {
      deps: {
        inline: [/@lobehub\//, /antd-style/],
      },
    },
    setupFiles: ['./src/test-setup.ts'],
    // 关闭 vite 测试期依赖预打包：运行中首次 import 新依赖会触发 re-optimize + 模块图
    // 重新求值，导致 @/stores/** 这类单例被实例化两份（测试里的 setUser 与组件读到的
    // store 不是同一个 → 交互后整棵 shell 被当成未登录卸载）。目标机 16 GB 上关闭后
    // 首轮 import 稍慢（~30s），但结果稳定。
    deps: {
      optimizer: {
        ssr: { enabled: false },
        web: { enabled: false },
      },
    },
    // Several heavy jsdom suites (channel-configuration, visual-billing-editor)
    // legitimately take >5s per test on contended CI runners; the vitest
    // default of 5000ms fails whichever of them crosses the line first. The
    // heaviest test measures ~3.2s uncontended, so 20s keeps headroom for the
    // ~4x slowdown observed on shared runners.
    testTimeout: 20000,
    // 目标机是 16 GB RAM / 32 核、无 swap。默认按 CPU 数起 32 个 jsdom worker 时，
    // 单个 worker 常驻约 250–400 MB，整套会吃掉 10 GB 以上并把整机打到 OOM/失去响应。
    // 6 个 worker（≈2.5 GB 峰值）对本仓 3.8k 用例仍是 8–12 分钟量级，留足系统与构建余量。
    // 需要更多并行时用 CLI `--maxWorkers` 或 `PLANETARIUM_TEST_WORKERS` 显式覆盖，不要改这里。
    maxWorkers: 6,
    clearMocks: true,
    restoreMocks: true,
    include: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'scripts/oxlint/__tests__/*.test.ts',
    ],
  },
})
