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
 * Monotonic ticket for favicon swaps. `main.tsx` applies the cached logo and
 * then the freshly fetched one, and `use-system-config` re-applies on config
 * changes; only the newest request may touch `<head>`, so a slow image can
 * never overwrite an icon that a later request already committed.
 */
let faviconRequestId = 0

/** Every `link[rel~="icon"]` the document is currently using as its favicon. */
function faviconLinks(): HTMLLinkElement[] {
  return [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')]
}

/** Replace the document favicon links with a single one pointing at `href`. */
function commitFavicon(href: string): void {
  const link = document.createElement('link')
  link.rel = 'icon'
  link.href = href
  faviconLinks().forEach((existing) => existing.remove())
  document.head.appendChild(link)
}

/**
 * Point the document favicon at the backend-configured logo URL.
 *
 * The new icon is preloaded as an image first and swapped in only after it
 * decoded, so a broken admin URL (offline host, HTML error page, 404) keeps
 * the bundled `link[rel="icon"]` instead of degrading to the browser's generic
 * globe. Malformed URLs and a URL that is already applied are no-ops.
 */
export function applyFaviconToDom(url: string): void {
  if (
    typeof document === 'undefined' ||
    typeof window === 'undefined' ||
    !url
  ) {
    return
  }

  let href: string
  try {
    href = new URL(url, window.location.href).href
  } catch {
    // Malformed URL: keep whatever icon the document already has.
    return
  }

  const existing = faviconLinks()
  if (existing.length === 1 && existing[0].href === href) return

  const requestId = ++faviconRequestId
  const commit = () => {
    if (requestId !== faviconRequestId) return
    commitFavicon(href)
  }

  // `Image` is always available in browsers; guard so a non-DOM environment
  // still applies the icon instead of silently skipping it.
  if (typeof Image === 'undefined') {
    commit()
    return
  }

  // Only a successful decode may replace the icon; a failed request stays
  // silent so the bundled `link[rel="icon"]` survives.
  const probe = new Image()
  probe.addEventListener('load', commit, { once: true })
  probe.src = href
}
