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
 * The copy affordance on every code block (model-square API sample, playground
 * messages, balance dialog, rendered responses) must confirm the action the same
 * way the rest of the console does: a top toast. The icon swap alone is easy to
 * miss on a long sample, and a tooltip is only visible while hovering.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { CodeBlock, CodeBlockCopyButton } from '../code-block'

const { toastSuccessMock, toastErrorMock, writeTextMock } = vi.hoisted(() => ({
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  writeTextMock: vi.fn(),
}))

// The shared helper is exercised in its own tests; here we only pin that the
// code block routes through it (so the execCommand fallback applies) instead of
// calling navigator.clipboard directly.
const { copyToClipboardMock } = vi.hoisted(() => ({
  copyToClipboardMock: vi.fn(),
}))

vi.mock('@/lib/copy-to-clipboard', () => ({
  copyToClipboard: copyToClipboardMock,
}))

vi.mock('sonner', () => ({
  toast: { success: toastSuccessMock, error: toastErrorMock },
}))

function renderCopyButton() {
  return render(
    <CodeBlock code='curl https://example.test/v1/models' language='bash'>
      <CodeBlockCopyButton />
    </CodeBlock>
  )
}

beforeEach(() => {
  toastSuccessMock.mockClear()
  toastErrorMock.mockClear()
  copyToClipboardMock.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('CodeBlockCopyButton feedback', () => {
  test('shows the copied toast after the code reaches the clipboard', async () => {
    copyToClipboardMock.mockResolvedValue(true)
    const { getByRole } = renderCopyButton()

    getByRole('button', { name: 'Copy code' }).click()

    await vi.waitFor(() => {
      expect(copyToClipboardMock).toHaveBeenCalledWith(
        'curl https://example.test/v1/models'
      )
      expect(toastSuccessMock).toHaveBeenCalledTimes(1)
    })
    expect(toastSuccessMock).toHaveBeenCalledWith('Copied to clipboard')
    expect(toastErrorMock).not.toHaveBeenCalled()
  })

  test('shows an error toast when every copy method fails', async () => {
    copyToClipboardMock.mockResolvedValue(false)
    const { getByRole } = renderCopyButton()

    getByRole('button', { name: 'Copy code' }).click()

    await vi.waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledTimes(1)
    })
    expect(toastErrorMock).toHaveBeenCalledWith('Failed to copy to clipboard')
    expect(toastSuccessMock).not.toHaveBeenCalled()
  })
})
