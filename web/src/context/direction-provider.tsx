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
import { DirectionProvider as BaseDirectionProvider } from '@base-ui/react/direction-provider'
import { useEffect } from 'react'

/**
 * Site direction is locked to LTR: the theme sheet no longer offers a
 * left-to-right / right-to-left switch (PRD ac-5), so this module is a fixed
 * shell instead of a cookie-backed state machine.
 *
 * 约束（星枢 0.0.3 / U03，改动前先读）：
 * - 必须继续从本文件导出同名的 `DirectionProvider`：`main.tsx` 与 6 个主题
 *   测试的 wrapper 都以该路径挂载，本轮不动挂载点。
 * - 必须在挂载时把 `document.documentElement` 的 `dir` 写成 `ltr`：
 *   `ui/sidebar.tsx` 的 `ltr:-translate-x-1/2` 与 `ui/calendar.tsx` 的 `rtl:`
 *   变体都以 `html[dir]` 为触发条件，缺少该属性会让侧栏拖拽手柄偏移 8px。
 * - 不再读取/写入 `dir` cookie：历史 RTL 偏好不会被恢复，刷新即回到 LTR；
 *   同时不再提供 `useDirection()` 状态机（全仓已无消费者）。
 */
const DIRECTION = 'ltr' as const

export function DirectionProvider(props: { children: React.ReactNode }) {
  // LTR is the only supported direction; writing it once is enough because the
  // value can never change at runtime.
  useEffect(() => {
    document.documentElement.setAttribute('dir', DIRECTION)
  }, [])

  return (
    <BaseDirectionProvider direction={DIRECTION}>
      {props.children}
    </BaseDirectionProvider>
  )
}
