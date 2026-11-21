import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Languages, X } from 'lucide-react'
import type { FieldTranslationStatus } from '../hooks/useFieldTranslation'
import { FieldTranslationBody } from './PromptTranslationPanel'

const MIN_SHEET_HEIGHT = 120
const MOBILE_BOTTOM_NAV_OFFSET = 54

export function clampSheetHeight(
  desiredHeight: number,
  viewportHeight: number,
  bottomOffset: number,
  minVisibleEditorSpace = 220
): number {
  const maxHeight = Math.max(0, viewportHeight - bottomOffset - minVisibleEditorSpace)
  const minHeight = Math.min(MIN_SHEET_HEIGHT, maxHeight)
  if (!Number.isFinite(desiredHeight)) {
    return minHeight
  }
  return Math.min(maxHeight, Math.max(minHeight, desiredHeight))
}

export interface MobileTranslationSheetProps {
  isOpen: boolean
  fieldLabel: string
  status: FieldTranslationStatus
  translatedText: string
  errorMessage: string | null
  isLoading: boolean
  height: number
  onHeightChange: (nextHeight: number) => void
  onRetry: () => void
  onClose: () => void
}

function getViewportHeight(): number {
  return typeof window !== 'undefined' ? window.innerHeight : 800
}

export const MobileTranslationSheet: React.FC<MobileTranslationSheetProps> = ({
  isOpen,
  fieldLabel,
  status,
  translatedText,
  errorMessage,
  isLoading,
  height,
  onHeightChange,
  onRetry,
  onClose,
}) => {
  const handleRef = useRef<HTMLDivElement | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    startY: number
    startHeight: number
  } | null>(null)
  const lastPointerEventRef = useRef<Event | null>(null)

  const [isDragging, setIsDragging] = useState(false)
  const [viewportHeight, setViewportHeight] = useState<number>(getViewportHeight)

  const clampedHeight = clampSheetHeight(height, viewportHeight, MOBILE_BOTTOM_NAV_OFFSET)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleResize = () => setViewportHeight(window.innerHeight)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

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

  const processMove = useCallback(
    (nativeEvent: PointerEvent) => {
      if (lastPointerEventRef.current === nativeEvent) return
      lastPointerEventRef.current = nativeEvent
      const drag = dragStateRef.current
      if (!drag) return
      if (nativeEvent.pointerId !== drag.pointerId) return
      if (!Number.isFinite(nativeEvent.clientY)) return
      const deltaY = drag.startY - nativeEvent.clientY
      const nextHeight = clampSheetHeight(
        drag.startHeight + deltaY,
        getViewportHeight(),
        MOBILE_BOTTOM_NAV_OFFSET
      )
      onHeightChange(nextHeight)
    },
    [onHeightChange]
  )

  const processEnd = useCallback((nativeEvent: PointerEvent) => {
    if (lastPointerEventRef.current === nativeEvent) return
    lastPointerEventRef.current = nativeEvent
    const drag = dragStateRef.current
    if (!drag) return
    if (nativeEvent.pointerId !== drag.pointerId) return
    try {
      handleRef.current?.releasePointerCapture?.(drag.pointerId)
    } catch {
      // ignore synthetic pointer capture errors
    }
    dragStateRef.current = null
    setIsDragging(false)
  }, [])

  useEffect(() => {
    if (!isDragging || typeof window === 'undefined') return
    const onWinMove = (e: PointerEvent) => processMove(e)
    const onWinUp = (e: PointerEvent) => processEnd(e)
    window.addEventListener('pointermove', onWinMove)
    window.addEventListener('pointerup', onWinUp)
    window.addEventListener('pointercancel', onWinUp)
    return () => {
      window.removeEventListener('pointermove', onWinMove)
      window.removeEventListener('pointerup', onWinUp)
      window.removeEventListener('pointercancel', onWinUp)
    }
  }, [isDragging, processMove, processEnd])

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (!Number.isFinite(event.clientY)) return
    dragStateRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: clampedHeight,
    }
    setIsDragging(true)
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // ignore synthetic pointer capture errors
    }
  }

  const handleSeparatorKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      onHeightChange(
        clampSheetHeight(clampedHeight + 24, getViewportHeight(), MOBILE_BOTTOM_NAV_OFFSET)
      )
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      onHeightChange(
        clampSheetHeight(clampedHeight - 24, getViewportHeight(), MOBILE_BOTTOM_NAV_OFFSET)
      )
    }
  }

  if (!isOpen) return null

  return (
    <div
      role="region"
      aria-label="プロンプト和訳"
      data-testid="mobile-translation-sheet"
      style={{ height: `${clampedHeight}px` }}
      className="fixed bottom-[calc(54px+env(safe-area-inset-bottom)+env(keyboard-inset-height,0px))] left-0 right-0 z-[45] flex flex-col bg-surface border-t border-[rgba(255,255,255,0.12)] rounded-t-2xl shadow-2xl overflow-hidden"
    >
      {/* Top Drag Handle */}
      <div
        ref={handleRef}
        data-testid="mobile-translation-sheet-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="和訳シートの高さを調整"
        aria-valuenow={clampedHeight}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={(e) => processMove(e.nativeEvent)}
        onPointerUp={(e) => processEnd(e.nativeEvent)}
        onPointerCancel={(e) => processEnd(e.nativeEvent)}
        onKeyDown={handleSeparatorKeyDown}
        className="w-full min-h-[44px] min-w-[44px] flex items-center justify-center cursor-ns-resize touch-none select-none shrink-0"
      >
        <span className="h-1 w-10 rounded-full bg-zinc-500" aria-hidden="true" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2 border-b border-[rgba(255,255,255,0.06)] shrink-0">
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
    </div>
  )
}

