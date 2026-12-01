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
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { SignUp } from '@/features/auth/sign-up'
import { ensureStatus } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

const searchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/(auth)/sign-up')({
  component: SignUp,
  validateSearch: searchSchema,
  beforeLoad: async ({ context, search }) => {
    // 注册开关与自用模式都来自 `/api/status`。直链进入时缓存可能还没就绪，
    // 必须先回源（`ensureStatus` 等待共享查询），否则会把已关闭注册的站点
    // 放行到表单，填完才失败。已登录用户与状态无关，仍按原顺序先跳转。
    const status = await ensureStatus(context.queryClient)
    const { auth } = useAuthStore.getState()

    // 已登录时注册页无意义：沿用原有跳转（非 `redirect`，避免 `/sign-in` 的
    // beforeLoad 再与注册链路互相覆盖）。
    if (auth.user) {
      throw redirect({ to: '/dashboard' })
    }

    // 注册关闭或自用模式下，注册页是死路：带上 `redirect` 回到登录页，
    // 由登录页决定是否展示注册入口（与 `sign-in/index.tsx` 的开关一致）。
    if (status?.self_use_mode_enabled || status?.register_enabled === false) {
      throw redirect({ to: '/sign-in', search, replace: true })
    }
  },
})
