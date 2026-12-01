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
/**
 * PRD ac-6: one backdrop implementation for the home hero, the auth pages and
 * the in-app shell.
 *
 * The home page used to ship a full copy of the backdrop CSS, the auth page
 * shipped its own star canvas / pointer glow, and the constellations were a
 * third DOM layer. This suite is the regression guard: the decorative layers
 * and the constellation geometry may only exist in `styles/ambient.css` and
 * `components/ambient/**`, and both page renditions must mount the shared
 * `AmbientBackground` component.
 *
 * The auth rendition moved to the page level in 0.0.7: the sky and the
 * deep-space scene are mounted once by `auth-layout.tsx` (viewport-measured, so
 * the form half is backed by the same scene), and the brand column owns neither
 * a backdrop nor the `border-r` that used to split the page.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC_DIR = path.resolve(process.cwd(), 'src')

function readSource(relativePath: string): string {
  return readFileSync(path.join(SRC_DIR, relativePath), 'utf8')
}

/**
 * Drop `/* … *\/` blocks so a doc comment that *names* an old contract (the
 * auth layout explains why it no longer passes `scoped`, the brand panel why the
 * divider left) is neither mistaken for the contract nor excused from it.
 */
function stripBlockComments(source: string): string {
  return source.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

const ambientCss = readSource('styles/ambient.css')
const landingCss = readSource('features/home/landing.css')
const deepSpaceCss = readSource('components/ambient/deep-space/deep-space.css')
const ambientLayers = readSource('components/ambient/ambient-layers.tsx')
const authLayout = stripBlockComments(
  readSource('features/auth/auth-layout.tsx')
)
const authBrandPanel = stripBlockComments(
  readSource('features/auth/components/auth-brand-panel.tsx')
)

/** Backdrop selectors that may only be declared by the shared sheet. */
const BACKDROP_SELECTORS = [
  '.pl-sky',
  '.pl-sky-galaxy',
  '.pl-sky-fog',
  '.pl-paper',
  '.pl-ink',
  '.pl-dust',
]

/**
 * Does a sheet *declare* (not merely mention) this selector?
 *
 * Anchored at the start of a line so a doc comment that names the backdrop
 * selectors — which the deep-space sheet does, to say it must not redeclare
 * them — is not mistaken for a rule.
 */
function declaresSelector(css: string, selector: string): boolean {
  const escaped = selector.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|\\n)[ \\t]*${escaped}[ \\t]*[{,:]`).test(css)
}

describe('shared backdrop stylesheet', () => {
  it('declares the backdrop layers exactly once, in styles/ambient.css', () => {
    for (const selector of BACKDROP_SELECTORS) {
      expect(declaresSelector(landingCss, selector)).toBe(false)
      expect(declaresSelector(deepSpaceCss, selector)).toBe(false)
      expect(declaresSelector(ambientCss, selector)).toBe(true)
    }
  })

  it('keeps the constellation animation out of CSS', () => {
    for (const css of [ambientCss, landingCss]) {
      expect(css).not.toContain('pl-const-line')
      expect(css).not.toContain('pl-const-node')
      expect(css).not.toContain('@keyframes pl-const-')
    }
  })

  it('supports the container-scoped rendition used by the auth column', () => {
    expect(ambientCss).toContain('.pl-sky--scoped')
    expect(ambientCss).toContain('.pl-paper--scoped')
    // The constellation ink still comes from the flavor tokens.
    expect(ambientCss).toMatch(/--pl-const-color:/)
  })
})

describe('shared constellation layer', () => {
  it('paints the constellations on the shared canvas, not as DOM', () => {
    expect(ambientLayers).not.toContain('pl-const-')
    expect(ambientLayers).not.toContain('<svg')
    expect(ambientLayers).toContain('data-ambient-scope')
  })
})

describe('page renditions mount the shared backdrop', () => {
  it('mounts the sky and the deep-space scene once, on the auth shell', () => {
    // ac-6: the auth page is one page-level scene. Both mounts live in the
    // layout, so the six `AuthLayout` pages share them and the brand column is
    // no longer a box that clips its own copy.
    expect(authLayout).toContain("data-slot='auth-shell'")
    expect(authLayout).toContain("data-slot='auth-backdrop'")
    expect(authLayout).toContain('aria-hidden')
    expect(authLayout).toContain('pointer-events-none')
    expect(authLayout).toContain('absolute inset-0')
    expect(authLayout).toContain('AmbientBackground')
    expect(authLayout).toContain('DeepSpaceScene')
  })

  it('measures the auth scene against the viewport, not a column', () => {
    // Neither the container-scoped sky (`containerRef`) nor the container-scoped
    // deep space (`scoped`) may come back: a column box is what hid the horizon
    // below `lg` and left the form half without a backdrop.
    expect(authLayout).not.toContain('containerRef')
    expect(authLayout).not.toContain('scoped')

    const sky = authLayout.match(/<AmbientBackground[^>]*>/)?.[0] ?? ''
    const scene = authLayout.match(/<DeepSpaceScene[^>]*>/)?.[0] ?? ''
    expect(sky).toContain("variant='app'")
    expect(scene).toContain("intensity='full'")
  })

  it('leaves no backdrop and no divider in the auth brand panel', () => {
    expect(authBrandPanel).toContain("data-slot='auth-brand-panel'")
    expect(authBrandPanel).not.toContain('AmbientBackground')
    expect(authBrandPanel).not.toContain('DeepSpaceScene')
    expect(authBrandPanel).not.toContain('auth-brand-backdrop')
    // The 1px vertical rule was the structural split the refinement removes; the
    // glass panel carries the depth instead.
    expect(authBrandPanel).not.toContain('border-r')
    expect(authBrandPanel).not.toContain('AuthStarDust')
    expect(authBrandPanel).not.toContain('AuthPointerGlow')
    // And it declares none of the shared backdrop selectors.
    for (const selector of BACKDROP_SELECTORS) {
      expect(authBrandPanel).not.toContain(selector)
    }
  })

  it('the home hero drives the layout-owned shared canvases', () => {
    const hero = readSource('features/home/components/sections/hero.tsx')
    const home = readSource('features/home/index.tsx')

    expect(hero).toContain('useAmbientCanvasRefs')
    expect(home).toContain('ambientVariant')
    expect(home).not.toContain('AuthStarDust')
  })

  it('asks for the deep-space scene on the default home branch only', () => {
    const home = readSource('features/home/index.tsx')
    const layout = readSource('components/layout/components/public-layout.tsx')

    // The layout owns the mount point; only the landing branch opts in, so the
    // loading / custom-content / iframe branches keep the plain starfield.
    expect(layout).toContain('DeepSpaceScene')
    expect(layout).toContain('deepSpace')
    expect(home.match(/deepSpace>/g)).toHaveLength(1)
  })
})
