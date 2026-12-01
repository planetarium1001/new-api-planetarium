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
import { createFileRoute } from '@tanstack/react-router'

import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout'
import { ThemeSwitch } from '@/components/theme-switch'
import { ForbiddenError } from '@/features/errors/forbidden'
import { GeneralError } from '@/features/errors/general-error'
import { MaintenanceError } from '@/features/errors/maintenance-error'
import { NotFoundError } from '@/features/errors/not-found-error'
import { UnauthorisedError } from '@/features/errors/unauthorized-error'

const ERROR_COMPONENTS: Record<string, React.ComponentType> = {
  unauthorized: UnauthorisedError,
  forbidden: ForbiddenError,
  'not-found': NotFoundError,
  'internal-server-error': GeneralError,
  'maintenance-error': MaintenanceError,
}

export const Route = createFileRoute('/_authenticated/errors/$error')({
  component: RouteComponent,
})

/**
 * Authenticated error page: a bare header plus the error illustration.
 *
 * 星枢 0.0.7 (PRD ac-5): the account trigger is gone from this header too. The
 * console keeps exactly one identity entry — the sidebar footer card — so a
 * second avatar dropdown cannot reappear here now that the shell header lost
 * its own (ac-4). The theme entry stays, because the error page can render
 * outside the normal shell chrome the user knows.
 *
 * Split from the file route so the mapping and the header contract can be
 * rendered directly in tests without building a router tree.
 */
export function ErrorPage(props: { error: string }) {
  const ErrorComponent = ERROR_COMPONENTS[props.error] ?? NotFoundError

  return (
    <>
      <Header>
        <div className='ms-auto flex items-center md:space-x-4'>
          <ThemeSwitch />
          <ConfigDrawer />
        </div>
      </Header>
      <div className='flex-1 [&>div]:h-full'>
        <ErrorComponent />
      </div>
    </>
  )
}

function RouteComponent() {
  const { error } = Route.useParams()
  return <ErrorPage error={error} />
}
