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
 * `navigator.clipboard` only exists in a secure context (HTTPS or localhost).
 * A deployment reached over plain HTTP on a LAN address — a normal preview or
 * intranet setup — gets `navigator.clipboard === undefined`, so the copy
 * affordances must fall back to `document.execCommand('copy')` instead of
 * reporting a failure the user cannot act on.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { copyToClipboard } from '../copy-to-clipboard'

const { execCommandMock } = vi.hoisted(() => ({ execCommandMock: vi.fn() }))

beforeEach(() => {
  execCommandMock.mockReset()
  document.execCommand =
    execCommandMock as unknown as typeof document.execCommand
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'clipboard')
})

describe('copyToClipboard', () => {
  test('uses the async Clipboard API when the context is secure', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(copyToClipboard('hello')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('hello')
    expect(execCommandMock).not.toHaveBeenCalled()
  })

  test('falls back to execCommand when navigator.clipboard is missing (plain HTTP)', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    execCommandMock.mockReturnValue(true)

    await expect(copyToClipboard('hello')).resolves.toBe(true)
    expect(execCommandMock).toHaveBeenCalledWith('copy')
    // The temporary textarea must not leak into the DOM.
    expect(document.querySelector('textarea')).toBeNull()
  })

  test('falls back to execCommand when the Clipboard API rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    execCommandMock.mockReturnValue(true)

    await expect(copyToClipboard('hello')).resolves.toBe(true)
    expect(execCommandMock).toHaveBeenCalledWith('copy')
  })

  test('reports failure only when every method fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    execCommandMock.mockReturnValue(false)

    await expect(copyToClipboard('hello')).resolves.toBe(false)
    expect(document.querySelector('textarea')).toBeNull()
  })
})
