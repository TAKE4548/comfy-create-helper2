import { useCallback, useEffect, useRef, useState } from 'react'
import { translateApi } from '../../../api/client'

export type FieldTranslationStatus = 'idle' | 'loading' | 'success' | 'empty' | 'error' | 'timeout'

export interface UseFieldTranslationOptions {
  timeoutMs?: number
}

export interface UseFieldTranslationResult {
  status: FieldTranslationStatus
  translatedText: string
  errorMessage: string | null
  isLoading: boolean
  sourceText: string
  translate: (text: string, options?: { force?: boolean }) => Promise<void>
  retry: () => Promise<void>
  reset: () => void
}

const DEFAULT_TIMEOUT_MS = 10_000

export function useFieldTranslation(options?: UseFieldTranslationOptions): UseFieldTranslationResult {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS

  const [status, setStatus] = useState<FieldTranslationStatus>('idle')
  const [translatedText, setTranslatedText] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [sourceText, setSourceText] = useState('')

  const requestIdRef = useRef(0)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSuccessTextRef = useRef<string | null>(null)
  const sourceTextRef = useRef('')
  const statusRef = useRef<FieldTranslationStatus>('idle')

  const clearTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearTimer()
      requestIdRef.current += 1
    }
  }, [clearTimer])

  const translate = useCallback(
    async (text: string, translateOptions?: { force?: boolean }) => {
      if (!text.trim()) {
        clearTimer()
        requestIdRef.current += 1
        lastSuccessTextRef.current = null
        sourceTextRef.current = text
        statusRef.current = 'idle'
        setSourceText(text)
        setStatus('idle')
        setTranslatedText('')
        setErrorMessage(null)
        setIsLoading(false)
        return
      }

      if (
        !translateOptions?.force &&
        statusRef.current === 'success' &&
        lastSuccessTextRef.current === text
      ) {
        return
      }

      clearTimer()
      const currentRequestId = ++requestIdRef.current
      sourceTextRef.current = text
      statusRef.current = 'loading'
      setSourceText(text)
      setStatus('loading')
      setIsLoading(true)
      setErrorMessage(null)

      timeoutRef.current = setTimeout(() => {
        if (requestIdRef.current !== currentRequestId) return
        requestIdRef.current += 1
        timeoutRef.current = null
        statusRef.current = 'timeout'
        setStatus('timeout')
        setErrorMessage('和訳の取得がタイムアウトしました')
        setIsLoading(false)
      }, timeoutMs)

      try {
        const res = await translateApi.translatePrompt({
          prompt: text,
          source_lang: 'en',
          target_lang: 'ja',
          repack: false,
        })

        if (requestIdRef.current !== currentRequestId) return
        clearTimer()

        if (!res.translated_prompt?.trim()) {
          statusRef.current = 'empty'
          setStatus('empty')
          setTranslatedText('')
          setErrorMessage('和訳を取得できませんでした（空の応答）')
          setIsLoading(false)
          return
        }

        lastSuccessTextRef.current = text
        statusRef.current = 'success'
        setStatus('success')
        setTranslatedText(res.translated_prompt)
        setErrorMessage(null)
        setIsLoading(false)
      } catch (err: unknown) {
        if (requestIdRef.current !== currentRequestId) return
        clearTimer()
        statusRef.current = 'error'
        setStatus('error')
        const rawMessage =
          typeof err === 'object' && err !== null && 'message' in err
            ? (err as { message?: unknown }).message
            : undefined
        setErrorMessage(
          typeof rawMessage === 'string' && rawMessage.length > 0
            ? rawMessage
            : '和訳の取得に失敗しました'
        )
        setIsLoading(false)
      }
    },
    [clearTimer, timeoutMs]
  )

  const retry = useCallback(async () => {
    await translate(sourceTextRef.current, { force: true })
  }, [translate])

  const reset = useCallback(() => {
    clearTimer()
    requestIdRef.current += 1
    lastSuccessTextRef.current = null
    sourceTextRef.current = ''
    statusRef.current = 'idle'
    setSourceText('')
    setStatus('idle')
    setTranslatedText('')
    setErrorMessage(null)
    setIsLoading(false)
  }, [clearTimer])

  return {
    status,
    translatedText,
    errorMessage,
    isLoading,
    sourceText,
    translate,
    retry,
    reset,
  }
}

