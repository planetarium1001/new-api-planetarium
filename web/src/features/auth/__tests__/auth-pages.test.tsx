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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { AuthLayout } from '../auth-layout'
import { OAuthCallbackScreen } from '../components/oauth-callback-screen'
import { ForgotPassword } from '../forgot-password'
import { SignIn } from '../sign-in'
import { UserAuthForm } from '../sign-in/components/user-auth-form'
import { SignUp } from '../sign-up'

beforeEach(() => {
  // jsdom has no 2d canvas; the star dust keeps its CSS backdrop only.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  useSystemConfigStore.setState({
    loading: false,
    config: {
      systemName: '星枢',
      logo: '/planetarium-logo.png',
      currency: { ...DEFAULT_CURRENCY_CONFIG },
    },
  })
})

type AuthPageOptions = {
  /**
   * Mount the page under its real `(auth)` route so pages that read their own
   * search (`sign-in` / `sign-up` redirect passthrough) see the URL they get in
   * the app. Omitted → the page renders on a bare `/` probe route.
   */
  path?: '/(auth)/sign-in' | '/(auth)/sign-up'
  /** Query string of the initial entry, e.g. `?redirect=%2Fkeys`. */
  search?: string
}

/**
 * Renders one auth page through a memory router so `Link` and the auth hooks
 * work as they do in the app. The surrounding `AuthLayout` is the real one; the
 * page component under test is unchanged upstream code.
 */
async function renderAuthPage(
  page: React.ReactNode,
  options: AuthPageOptions = {}
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {})

  const root = createRootRoute({ component: Outlet })
  const pageRoute = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => page,
  })
  // Virtual `(auth)` group: the child route ids become `/(auth)/sign-in` and
  // `/(auth)/sign-up`, matching the generated file routes the pages query.
  const authRoute = createRoute({ getParentRoute: () => root, id: '/(auth)' })
  const signInRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/sign-in',
    component: () =>
      options.path === '/(auth)/sign-in' ? (
        page
      ) : (
        <div>sign-in placeholder</div>
      ),
  })
  const signUpRoute = createRoute({
    getParentRoute: () => authRoute,
    path: '/sign-up',
    component: () =>
      options.path === '/(auth)/sign-up' ? (
        page
      ) : (
        <div>sign-up placeholder</div>
      ),
  })
  let initialEntry = '/'
  if (options.path === '/(auth)/sign-in') {
    initialEntry = `/sign-in${options.search ?? ''}`
  } else if (options.path === '/(auth)/sign-up') {
    initialEntry = `/sign-up${options.search ?? ''}`
  }
  const router = createRouter({
    routeTree: root.addChildren([
      pageRoute,
      authRoute.addChildren([signInRoute, signUpRoute]),
    ]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  await router.load()

  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  const main = await screen.findByRole('main')
  return { main }
}

describe('auth pages inside the split layout', () => {
  it('renders the sign-in form fields inside the shared layout', async () => {
    const { main } = await renderAuthPage(
      <AuthLayout>
        <UserAuthForm />
      </AuthLayout>
    )

    expect(within(main).getByLabelText('Username or Email')).toBeInTheDocument()
    expect(within(main).getByLabelText('Password')).toBeInTheDocument()
    expect(
      within(main).getByRole('button', { name: 'Sign in' })
    ).toBeInTheDocument()
    expect(screen.getByRole('complementary')).toBe(
      document.querySelector('[data-slot="auth-brand-panel"]')
    )
  })

  it('renders the registration form fields inside the shared layout', async () => {
    const { main } = await renderAuthPage(<SignUp />, {
      path: '/(auth)/sign-up',
    })

    expect(
      within(main).getByRole('heading', { name: 'Create an account' })
    ).toBeInTheDocument()
    expect(within(main).getByLabelText('Username')).toBeInTheDocument()
    expect(
      within(main).getByRole('button', { name: 'Create account' })
    ).toBeInTheDocument()
  })

  it('keeps the destination when the sign-in page links to sign-up', async () => {
    const { main } = await renderAuthPage(<SignIn />, {
      path: '/(auth)/sign-in',
      search: '?redirect=%2Fkeys',
    })

    const link = within(main).getByRole('link', { name: 'Sign up' })
    // 星枢 0.0.8 (ac-6): switching to registration must not drop the deep link
    // the visitor originally followed.
    expect(link).toHaveAttribute('href', '/sign-up?redirect=%2Fkeys')
  })

  it('keeps the destination when the sign-up page links back to sign-in', async () => {
    const { main } = await renderAuthPage(<SignUp />, {
      path: '/(auth)/sign-up',
      search: '?redirect=%2Fkeys',
    })

    const link = within(main).getByRole('link', { name: 'Sign in' })
    expect(link).toHaveAttribute('href', '/sign-in?redirect=%2Fkeys')
  })

  it('renders the password recovery form inside the shared layout', async () => {
    const { main } = await renderAuthPage(<ForgotPassword />)

    expect(
      within(main).getByRole('heading', { name: 'Forgot password' })
    ).toBeInTheDocument()
    expect(within(main).getByLabelText('Email')).toBeInTheDocument()
    expect(
      within(main).getByRole('button', { name: 'Send reset email' })
    ).toBeInTheDocument()
  })

  it('renders the OAuth callback screen inside the shared layout', async () => {
    const { main } = await renderAuthPage(
      <OAuthCallbackScreen provider='github' mode='login' />
    )

    expect(
      within(main).getByRole('heading', { name: /Signing you in with/ })
    ).toBeInTheDocument()
    expect(
      within(main).getByText('Processing OAuth response...')
    ).toBeInTheDocument()
  })
})
