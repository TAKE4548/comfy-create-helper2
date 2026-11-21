import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import {
  PromptTranslationPanel,
  computeFloatingPanelPosition,
  type RectLike,
} from '../PromptTranslationPanel'

function makeRect(top: number, left: number, width: number, height: number): RectLike {
  return { top, left, width, height, right: left + width, bottom: top + height }
}

function rectsOverlap(a: { top: number; left: number; width: number; height: number }, b: RectLike): boolean {
  const aRight = a.left + a.width
  const aBottom = a.top + a.height
  return a.left < b.right && aRight > b.left && a.top < b.bottom && aBottom > b.top
}

describe('computeFloatingPanelPosition', () => {
  it('[REQ-434/AC-8] places panel on the right when editorRect.right + 12 + panelWidth fits viewport', () => {
    const editor = makeRect(100, 40, 400, 180)
    const pos = computeFloatingPanelPosition(
      { width: 1280, height: 800 },
      editor,
      [editor],
      { width: 320, height: 220 }
    )

    expect(pos.placement).toBe('right')
    expect(pos.left).toBe(editor.right + 12)
    expect(pos.top).toBe(100)
    expect(pos.maxHeight).toBeGreaterThanOrEqual(220)
  })

  it('[REQ-434/AC-8] falls back to below max(avoidRects.bottom)+8 when right side lacks space', () => {
    const editor = makeRect(80, 600, 450, 160)
    const chip = makeRect(220, 620, 200, 60) // bottom = 280
    const pos = computeFloatingPanelPosition(
      { width: 1200, height: 800 },
      editor,
      [editor, chip],
      { width: 320, height: 220 }
    )

    expect(pos.placement).toBe('below')
    expect(pos.top).toBe(288)
    expect(rectsOverlap({ top: pos.top, left: pos.left, width: 320, height: 220 }, editor)).toBe(false)
    expect(rectsOverlap({ top: pos.top, left: pos.left, width: 320, height: 220 }, chip)).toBe(false)
  })

  it('[REQ-434/AC-8] falls back to above min(avoidRects.top)-panelHeight-8 when right and below lack space', () => {
    const editor = makeRect(420, 600, 450, 240)
    const active = makeRect(500, 610, 400, 40)
    const pos = computeFloatingPanelPosition(
      { width: 1200, height: 760 },
      editor,
      [editor, active],
      { width: 320, height: 220 }
    )

    expect(pos.placement).toBe('above')
    expect(pos.top).toBe(420 - 220 - 8)
    expect(rectsOverlap({ top: pos.top, left: pos.left, width: 320, height: 220 }, editor)).toBe(false)
    expect(rectsOverlap({ top: pos.top, left: pos.left, width: 320, height: 220 }, active)).toBe(false)
  })

  it('[REQ-434/AC-8] clamps maxHeight on the larger vertical margin and guarantees non-intersection when neither fits fully', () => {
    const editor = makeRect(180, 600, 450, 220) // top=180 (spaceAbove=160), bottom=400 (spaceBelow=180 in 600h)
    const pos = computeFloatingPanelPosition(
      { width: 1200, height: 600 },
      editor,
      [editor],
      { width: 320, height: 260 }
    )

    expect(pos.placement).toBe('below')
    expect(pos.top).toBe(408)
    expect(pos.maxHeight).toBe(600 - 12 - 408)
    expect(rectsOverlap({ top: pos.top, left: pos.left, width: 320, height: pos.maxHeight }, editor)).toBe(false)

    // Now test case where above space is larger
    const editorLow = makeRect(300, 600, 450, 220) // spaceAbove=280, spaceBelow=60
    const posAbove = computeFloatingPanelPosition(
      { width: 1200, height: 600 },
      editorLow,
      [editorLow],
      { width: 320, height: 320 }
    )
    expect(posAbove.placement).toBe('above')
    expect(posAbove.top).toBe(12)
    expect(posAbove.maxHeight).toBe(300 - 8 - 12)
    expect(
      rectsOverlap({ top: posAbove.top, left: posAbove.left, width: 320, height: posAbove.maxHeight }, editorLow)
    ).toBe(false)
  })
})

describe('PromptTranslationPanel', () => {
  const writeTextMock = vi.fn()

  beforeEach(() => {
    writeTextMock.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('[REQ-434/AC-6] portals into document.body as a non-modal region without modal-backdrop or role=dialog', () => {
    render(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive Prompt"
        status="success"
        translatedText="1人の少女"
        errorMessage={null}
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const panel = screen.getByTestId('desktop-translation-panel')
    expect(panel.parentElement).toBe(document.body)
    expect(panel).toHaveAttribute('role', 'region')
    expect(panel).toHaveAttribute('aria-label', 'プロンプト和訳')
    expect(panel).toHaveClass('fixed', 'z-40')
    expect(document.querySelector('.modal-backdrop')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('[REQ-434/AC-7] positions panel to avoid activeEl and expandedChipEl rects', () => {
    const editorEl = document.createElement('div')
    const activeEl = document.createElement('input')
    const expandedChipEl = document.createElement('div')
    vi.spyOn(editorEl, 'getBoundingClientRect').mockReturnValue(makeRect(100, 600, 500, 150) as DOMRect)
    vi.spyOn(activeEl, 'getBoundingClientRect').mockReturnValue(makeRect(140, 620, 200, 36) as DOMRect)
    vi.spyOn(expandedChipEl, 'getBoundingClientRect').mockReturnValue(makeRect(200, 620, 260, 120) as DOMRect)

    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })

    render(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive Prompt"
        status="success"
        translatedText="青い空"
        errorMessage={null}
        isLoading={false}
        editorEl={editorEl}
        activeEl={activeEl}
        expandedChipEl={expandedChipEl}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const panel = screen.getByTestId('desktop-translation-panel')
    const topPx = Number.parseFloat(panel.style.top)
    // editor right (1100) + 12 + 320 > 1280 - 12 -> falls back below expandedChipEl (bottom=320) + 8 = 328
    expect(topPx).toBe(328)
  })

  it('[REQ-434/AC-12] renders loading with preserved translation, empty, error (untruncated), and timeout states', () => {
    const { rerender } = render(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive"
        status="loading"
        translatedText="前回の和訳テキスト"
        errorMessage={null}
        isLoading={true}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByText(/和訳を取得中/)).toBeInTheDocument()
    expect(screen.getByText('前回の和訳テキスト')).toBeInTheDocument()

    rerender(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive"
        status="empty"
        translatedText=""
        errorMessage="和訳を取得できませんでした（空の応答）"
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )
    expect(screen.getByText('和訳を取得できませんでした（空の応答）')).toBeInTheDocument()

    const longError = '非常に長いエラーメッセージが省略されずに折り返されて全文表示されること: HTTP 500 Internal Server Error'
    rerender(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive"
        status="error"
        translatedText=""
        errorMessage={longError}
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )
    const errorEl = screen.getByText(longError)
    expect(errorEl).toBeInTheDocument()
    expect(errorEl).toHaveClass('break-words')
    expect(errorEl).not.toHaveClass('truncate')

    rerender(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive"
        status="timeout"
        translatedText=""
        errorMessage="和訳の取得がタイムアウトしました"
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    )
    expect(screen.getByText('和訳の取得がタイムアウトしました')).toBeInTheDocument()
  })

  it('[REQ-434/AC-12] supports retry, copy, close button, Escape key, and 44x44px touch targets', () => {
    const onRetry = vi.fn()
    const onClose = vi.fn()

    const { rerender } = render(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Very Long Prompt Field Title For Truncate Check"
        status="error"
        translatedText=""
        errorMessage="失敗しました"
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={onRetry}
        onClose={onClose}
      />
    )

    const retryBtn = screen.getByRole('button', { name: /再試行/ })
    expect(retryBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]')
    fireEvent.click(retryBtn)
    expect(onRetry).toHaveBeenCalledTimes(1)

    const closeBtn = screen.getByRole('button', { name: '閉じる' })
    expect(closeBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]')
    fireEvent.click(closeBtn)
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)

    rerender(
      <PromptTranslationPanel
        isOpen={true}
        fieldLabel="Positive"
        status="success"
        translatedText="コピー対象和訳"
        errorMessage={null}
        isLoading={false}
        editorEl={null}
        activeEl={null}
        expandedChipEl={null}
        onRetry={onRetry}
        onClose={onClose}
      />
    )
    const copyBtn = screen.getByRole('button', { name: /コピー/ })
    expect(copyBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]')
    fireEvent.click(copyBtn)
    expect(writeTextMock).toHaveBeenCalledWith('コピー対象和訳')
  })
})
