import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Check, Copy, Languages, RefreshCw, X } from 'lucide-react'
import type { FieldTranslationStatus } from '../hooks/useFieldTranslation'

export interface RectLike {
  top: number
  left: number
  right: number
  bottom: number
  width: number
  height: number
}

const VIEWPORT_MARGIN = 12
const RIGHT_GAP = 12
const VERTICAL_GAP = 8
const DEFAULT_PANEL_WIDTH = 320
const DEFAULT_PANEL_HEIGHT = 220

export function computeFloatingPanelPosition(
  viewport: { width: number; height: number },
  editorRect: RectLike,
  avoidRects: RectLike[],
  panelSize: { width: number; height: number }
): { top: number; left: number; maxHeight: number; placement: 'right' | 'below' | 'above' } {
  const effectiveAvoids = avoidRects.length > 0 ? avoidRects : [editorRect]
  const avoidBottom = Math.max(...effectiveAvoids.map((r) => r.bottom))
  const avoidTop = Math.min(...effectiveAvoids.map((r) => r.top))

  if (editorRect.right + RIGHT_GAP + panelSize.width <= viewport.width - VIEWPORT_MARGIN) {
    const left = editorRect.right + RIGHT_GAP
    const availHeight = Math.max(0, viewport.height - VIEWPORT_MARGIN * 2)
    const effectiveHeight = Math.min(panelSize.height, availHeight)
    const top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(editorRect.top, viewport.height - VIEWPORT_MARGIN - effectiveHeight)
    )
    const maxHeight = Math.max(0, viewport.height - VIEWPORT_MARGIN - top)
    return { top, left, maxHeight, placement: 'right' }
  }

  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(editorRect.left, viewport.width - VIEWPORT_MARGIN - panelSize.width)
  )

  const belowTop = Math.max(VIEWPORT_MARGIN, avoidBottom + VERTICAL_GAP)
  const spaceBelow = Math.max(0, viewport.height - VIEWPORT_MARGIN - belowTop)
  if (spaceBelow >= panelSize.height) {
    return { top: belowTop, left, maxHeight: spaceBelow, placement: 'below' }
  }

  const spaceAbove = Math.max(0, avoidTop - VERTICAL_GAP - VIEWPORT_MARGIN)
  if (spaceAbove >= panelSize.height) {
    const top = avoidTop - panelSize.height - VERTICAL_GAP
    return {
      top,
      left,
      maxHeight: Math.max(0, avoidTop - VERTICAL_GAP - top),
      placement: 'above',
    }
  }

  if (spaceBelow >= spaceAbove) {
    return { top: belowTop, left, maxHeight: spaceBelow, placement: 'below' }
  }

  return { top: VIEWPORT_MARGIN, left, maxHeight: spaceAbove, placement: 'above' }
}

export interface PromptTranslationPanelProps {
  isOpen: boolean
  fieldLabel: string
  status: FieldTranslationStatus
  translatedText: string
  errorMessage: string | null
  isLoading: boolean
  editorEl: HTMLElement | null
  activeEl: HTMLElement | null
  expandedChipEl: HTMLElement | null
  onRetry: () => void
  onClose: () => void
  panelRef?: React.RefObject<HTMLDivElement | null>
}

function getFallbackEditorRect(viewport: { width: number; height: number }): RectLike {
  const width = Math.min(360, Math.max(200, viewport.width - 48))
  return { top: 80, left: 24, right: 24 + width, bottom: 200, width, height: 120 }
}

export interface FieldTranslationBodyProps {
  status: FieldTranslationStatus
  translatedText: string
  errorMessage: string | null
  isLoading: boolean
  onRetry: () => void
}

/**
 * Shared translation status/result body used by both desktop floating panel and mobile sheet.
 */
export const FieldTranslationBody: React.FC<FieldTranslationBodyProps> = ({
  status,
  translatedText,
  errorMessage,
  isLoading,
  onRetry,
}) => {
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopy = () => {
    if (!translatedText) return
    void navigator.clipboard?.writeText?.(translatedText)?.catch(() => {})
    setCopied(true)
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000)
  }

  const showErrorState = status === 'error' || status === 'timeout'
  const resolvedErrorText =
    errorMessage ||
    (status === 'timeout' ? '和訳の取得がタイムアウトしました' : '和訳の取得に失敗しました')

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2 custom-scrollbar">
      {(isLoading || status === 'loading') && (
        <div className="flex items-center gap-2 text-xs text-[#A59BFF]">
          <RefreshCw size={13} className="animate-spin shrink-0" />
          <span>和訳を取得中...</span>
        </div>
      )}

      {showErrorState && (
        <div className="p-2.5 rounded-lg bg-red-900/30 border border-red-800/50 space-y-2">
          <div className="flex items-start gap-2 text-xs text-red-200">
            <AlertCircle size={14} className="text-red-400 shrink-0 mt-0.5" />
            <span className="min-w-0 flex-1 break-words">{resolvedErrorText}</span>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] min-w-[44px] touch-manipulation px-3 py-1.5 flex items-center gap-1.5 rounded-lg bg-red-800/50 hover:bg-red-800/70 text-xs font-medium text-red-100 transition-colors"
            >
              <RefreshCw size={12} />
              <span>再試行</span>
            </button>
          </div>
        </div>
      )}

      {status === 'empty' && (
        <div className="p-2.5 rounded-lg bg-surface-2/80 border border-[rgba(255,255,255,0.08)] space-y-2">
          <p className="text-xs text-zinc-300 break-words">
            {errorMessage || '和訳を取得できませんでした（空の応答）'}
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] min-w-[44px] touch-manipulation px-3 py-1.5 flex items-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-zinc-200 transition-colors"
            >
              <RefreshCw size={12} />
              <span>再試行</span>
            </button>
          </div>
        </div>
      )}

      {translatedText && (status === 'success' || isLoading || status === 'loading') && (
        <div className="space-y-2">
          <div className="p-2.5 rounded-lg bg-surface-2/60 border border-[rgba(255,255,255,0.06)] text-xs text-zinc-200 whitespace-pre-wrap break-words select-text">
            {translatedText}
          </div>
          {status === 'success' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] min-w-[44px] touch-manipulation px-3 py-1 flex items-center justify-center gap-1.5 rounded-lg text-[11px] text-zinc-300 hover:text-zinc-100 hover:bg-white/5 transition-colors"
              >
                {copied ? <Check size={12} className="text-accent-green" /> : <Copy size={12} />}
                <span>{copied ? 'コピー完了' : 'コピー'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {status === 'idle' && !isLoading && (
        <p className="text-xs text-zinc-400">英語プロンプトを入力すると自動和訳が表示されます</p>
      )}
    </div>
  )
}

export const PromptTranslationPanel: React.FC<PromptTranslationPanelProps> = ({
  isOpen,
  fieldLabel,
  status,
  translatedText,
  errorMessage,
  isLoading,
  editorEl,
  activeEl,
  expandedChipEl,
  onRetry,
  onClose,
  panelRef,
}) => {
  const localPanelRef = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState<{
    top: number
    left: number
    maxHeight: number
    placement: 'right' | 'below' | 'above'
  }>({ top: 80, left: 24, maxHeight: 320, placement: 'right' })

  const setMergedRef = useCallback(
    (node: HTMLDivElement | null) => {
      localPanelRef.current = node
      if (panelRef) {
        ;(panelRef as React.MutableRefObject<HTMLDivElement | null>).current = node
      }
    },
    [panelRef]
  )

  const updatePosition = useCallback(() => {
    if (!isOpen || typeof window === 'undefined') return
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    const editorRect: RectLike = editorEl
      ? editorEl.getBoundingClientRect()
      : getFallbackEditorRect(viewport)
    const avoidRects: RectLike[] = [editorEl, activeEl, expandedChipEl]
      .filter((el): el is HTMLElement => el !== null)
      .map((el) => el.getBoundingClientRect())

    const measured = localPanelRef.current?.getBoundingClientRect()
    const panelSize = {
      width: measured && measured.width > 0 ? measured.width : DEFAULT_PANEL_WIDTH,
      height: measured && measured.height > 0 ? measured.height : DEFAULT_PANEL_HEIGHT,
    }

    const next = computeFloatingPanelPosition(viewport, editorRect, avoidRects, panelSize)
    setPosition((prev) =>
      prev.top === next.top &&
      prev.left === next.left &&
      prev.maxHeight === next.maxHeight &&
      prev.placement === next.placement
        ? prev
        : next
    )
  }, [isOpen, editorEl, activeEl, expandedChipEl])

  useLayoutEffect(() => {
    if (!isOpen) return
    updatePosition()
  }, [isOpen, updatePosition, translatedText, status, errorMessage])

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return

    const handleReposition = () => updatePosition()
    window.addEventListener('resize', handleReposition)
    window.addEventListener('scroll', handleReposition, true)

    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleReposition)
      for (const el of [editorEl, activeEl, expandedChipEl, localPanelRef.current]) {
        if (el) resizeObserver.observe(el)
      }
    }

    return () => {
      window.removeEventListener('resize', handleReposition)
      window.removeEventListener('scroll', handleReposition, true)
      resizeObserver?.disconnect()
    }
  }, [isOpen, editorEl, activeEl, expandedChipEl, updatePosition])

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <div
      ref={setMergedRef}
      role="region"
      aria-label="プロンプト和訳"
      data-testid="desktop-translation-panel"
      data-placement={position.placement}
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        maxHeight: `${position.maxHeight}px`,
      }}
      className="fixed z-40 w-80 max-w-[calc(100vw-24px)] flex flex-col bg-surface border border-[rgba(255,255,255,0.1)] rounded-xl shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-2 border-b border-[rgba(255,255,255,0.06)] shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Languages size={16} className="text-[#7C6FDD] shrink-0" />
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-100">
            {fieldLabel}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="閉じる"
          className="min-h-[44px] min-w-[44px] touch-manipulation shrink-0 flex items-center justify-center text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-white/5 transition-colors"
        >
          <X size={16} />
        </button>
      </div>

      <FieldTranslationBody
        status={status}
        translatedText={translatedText}
        errorMessage={errorMessage}
        isLoading={isLoading}
        onRetry={onRetry}
      />
    </div>,
    document.body
  )
}

