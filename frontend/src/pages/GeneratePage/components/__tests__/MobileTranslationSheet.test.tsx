import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MobileTranslationSheet, clampSheetHeight } from '../MobileTranslationSheet'

class JsdomPointerEvent extends MouseEvent {
  pointerId: number
  pointerType: string

  constructor(type: string, params: PointerEventInit = {}) {
    super(type, params)
    this.pointerId = params.pointerId ?? 0
    this.pointerType = params.pointerType ?? 'mouse'
  }
}

describe('clampSheetHeight', () => {
  it('[REQ-434/AC-10] clamps desiredHeight between minimum floor and viewport - bottomOffset - minVisibleEditorSpace', () => {
    // viewport=800, bottomOffset=54, minVisible=220 => max=526
    expect(clampSheetHeight(300, 800, 54)).toBe(300)
    expect(clampSheetHeight(900, 800, 54)).toBe(526)
    expect(clampSheetHeight(40, 800, 54)).toBeGreaterThanOrEqual(120)
    expect(clampSheetHeight(40, 800, 54)).toBeLessThanOrEqual(526)
  })

  it('[REQ-434/AC-10] prioritizes minVisibleEditorSpace on short viewports', () => {
    // viewport=360, bottomOffset=54, minVisible=220 => max=86
    expect(clampSheetHeight(200, 360, 54)).toBe(86)
    expect(clampSheetHeight(20, 360, 54)).toBe(86)
  })
})

describe('MobileTranslationSheet', () => {
  const originalPointerEvent = window.PointerEvent

  beforeEach(() => {
    window.PointerEvent = JsdomPointerEvent as unknown as typeof PointerEvent
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    })
  })

  afterEach(() => {
    window.PointerEvent = originalPointerEvent
  })

  it('[REQ-434/AC-9] renders non-modal region without backdrop or role=dialog so upper controls remain accessible', () => {
    const onUpperClick = vi.fn()
    render(
      <div>
        <button type="button" onClick={onUpperClick}>
          Upper Editor Input
        </button>
        <MobileTranslationSheet
          isOpen={true}
          fieldLabel="Positive Prompt"
          status="success"
          translatedText="1人の少女"
          errorMessage={null}
          isLoading={false}
          height={240}
          onHeightChange={vi.fn()}
          onRetry={vi.fn()}
          onClose={vi.fn()}
        />
      </div>
    )

    const sheet = screen.getByTestId('mobile-translation-sheet')
    expect(sheet).toHaveAttribute('role', 'region')
    expect(sheet).toHaveAttribute('aria-label', 'プロンプト和訳')
    expect(sheet).toHaveClass('fixed', 'left-0', 'right-0', 'z-[45]')
    expect(document.querySelector('.modal-backdrop')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Upper Editor Input' }))
    expect(onUpperClick).toHaveBeenCalledTimes(1)
  })

  it('[REQ-434/AC-10] resizes sheet height via top drag handle pointer events within clamped bounds', () => {
    const onHeightChange = vi.fn()
    render(
      <MobileTranslationSheet
        isOpen={true}
        fieldLabel="Positive Prompt"
        status="success"
        translatedText="1人の少女"
        errorMessage={null}
        isLoading={false}
        height={240}
        onHeightChange={onHeightChange}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const handle = screen.getByTestId('mobile-translation-sheet-handle')
    expect(handle).toHaveAttribute('role', 'separator')
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal')
    expect(handle).toHaveAttribute('aria-label', '和訳シートの高さを調整')
    expect(handle).toHaveClass('touch-none', 'min-h-[44px]')

    fireEvent.pointerDown(handle, { pointerId: 1, clientY: 500, button: 0, pointerType: 'touch' })
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 420 }) // deltaY = +80 -> 320
    expect(onHeightChange).toHaveBeenLastCalledWith(320)

    // Drag way up past max (800 - 54 - 220 = 526)
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 0 })
    expect(onHeightChange).toHaveBeenLastCalledWith(526)

    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 0 })
    const callsAfterUp = onHeightChange.mock.calls.length
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 300 })
    expect(onHeightChange).toHaveBeenCalledTimes(callsAfterUp)
  })

  it('[REQ-434/AC-11] reflects height prop and closes via close button or Escape key', () => {
    const onClose = vi.fn()
    render(
      <MobileTranslationSheet
        isOpen={true}
        fieldLabel="Positive Prompt"
        status="success"
        translatedText="1人の少女"
        errorMessage={null}
        isLoading={false}
        height={310}
        onHeightChange={vi.fn()}
        onRetry={vi.fn()}
        onClose={onClose}
      />
    )

    const sheet = screen.getByTestId('mobile-translation-sheet')
    expect(sheet.style.height).toBe('310px')

    const closeBtn = screen.getByRole('button', { name: '閉じる' })
    expect(closeBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]')
    fireEvent.click(closeBtn)
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('[REQ-434/AC-12] displays loading, empty, error (break-words), timeout states and overscroll-contain body', () => {
    const onRetry = vi.fn()
    const { rerender } = render(
      <MobileTranslationSheet
        isOpen={true}
        fieldLabel="Positive"
        status="loading"
        translatedText="保持された和訳"
        errorMessage={null}
        isLoading={true}
        height={240}
        onHeightChange={vi.fn()}
        onRetry={onRetry}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByText(/和訳を取得中/)).toBeInTheDocument()
    expect(screen.getByText('保持された和訳')).toBeInTheDocument()

    const scrollBody = screen.getByTestId('mobile-translation-sheet').querySelector('.overscroll-contain')
    expect(scrollBody).not.toBeNull()
    expect(scrollBody).toHaveClass('overflow-y-auto')

    rerender(
      <MobileTranslationSheet
        isOpen={true}
        fieldLabel="Positive"
        status="empty"
        translatedText=""
        errorMessage="和訳を取得できませんでした（空の応答）"
        isLoading={false}
        height={240}
        onHeightChange={vi.fn()}
        onRetry={onRetry}
        onClose={vi.fn()}
      />
    )
    expect(screen.getByText('和訳を取得できませんでした（空の応答）')).toBeInTheDocument()

    rerender(
      <MobileTranslationSheet
        isOpen={true}
        fieldLabel="Positive"
        status="timeout"
        translatedText=""
        errorMessage="和訳の取得がタイムアウトしました"
        isLoading={false}
        height={240}
        onHeightChange={vi.fn()}
        onRetry={onRetry}
        onClose={vi.fn()}
      />
    )
    const msg = screen.getByText('和訳の取得がタイムアウトしました')
    expect(msg).toHaveClass('break-words')
    expect(msg).not.toHaveClass('truncate')

    const retryBtn = screen.getByRole('button', { name: /再試行/ })
    expect(retryBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]')
    fireEvent.click(retryBtn)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
