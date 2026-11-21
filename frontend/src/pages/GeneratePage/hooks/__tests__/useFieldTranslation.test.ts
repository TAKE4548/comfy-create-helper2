import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFieldTranslation } from '../useFieldTranslation'
import { translateApi } from '../../../../api/client'
import type { PromptTranslateResponse } from '../../../../api/types'

function makeResponse(translatedPrompt: string): PromptTranslateResponse {
  return {
    translated_prompt: translatedPrompt,
    meta: {
      total_chunks: 1,
      cached_chunks: 0,
      api_requested_chunks: 1,
      billed_characters: translatedPrompt.length,
      provider: 'google_cloud',
    },
  }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useFieldTranslation', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('[REQ-434/AC-12] initializes with idle status and empty translation state', () => {
    const { result } = renderHook(() => useFieldTranslation())

    expect(result.current.status).toBe('idle')
    expect(result.current.translatedText).toBe('')
    expect(result.current.errorMessage).toBeNull()
    expect(result.current.isLoading).toBe(false)
    expect(result.current.sourceText).toBe('')
  })

  it('[REQ-434/AC-12] translates prompt with en->ja and repack=false and transitions to success', async () => {
    const spy = vi
      .spyOn(translateApi, 'translatePrompt')
      .mockResolvedValueOnce(makeResponse('1人の少女、笑顔'))

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('1girl, smile')
    })

    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith({
      prompt: '1girl, smile',
      source_lang: 'en',
      target_lang: 'ja',
      repack: false,
    })
    expect(result.current.status).toBe('success')
    expect(result.current.translatedText).toBe('1人の少女、笑顔')
    expect(result.current.errorMessage).toBeNull()
    expect(result.current.isLoading).toBe(false)
    expect(result.current.sourceText).toBe('1girl, smile')
  })

  it('[REQ-434/AC-12] resets to idle without calling API when text is empty or whitespace', async () => {
    const spy = vi
      .spyOn(translateApi, 'translatePrompt')
      .mockResolvedValueOnce(makeResponse('青い空'))

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('blue sky')
    })
    expect(result.current.translatedText).toBe('青い空')

    await act(async () => {
      await result.current.translate('   ')
    })

    expect(spy).toHaveBeenCalledTimes(1)
    expect(result.current.status).toBe('idle')
    expect(result.current.translatedText).toBe('')
    expect(result.current.errorMessage).toBeNull()
    expect(result.current.isLoading).toBe(false)
  })

  it('[REQ-434/AC-12] preserves previous translatedText while loading next request', async () => {
    const deferred = createDeferred<PromptTranslateResponse>()
    vi.spyOn(translateApi, 'translatePrompt')
      .mockResolvedValueOnce(makeResponse('1人の少女'))
      .mockReturnValueOnce(deferred.promise)

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('1girl')
    })
    expect(result.current.translatedText).toBe('1人の少女')

    let pendingPromise!: Promise<void>
    act(() => {
      pendingPromise = result.current.translate('1girl, blue sky')
    })

    expect(result.current.status).toBe('loading')
    expect(result.current.isLoading).toBe(true)
    expect(result.current.errorMessage).toBeNull()
    expect(result.current.translatedText).toBe('1人の少女')

    await act(async () => {
      deferred.resolve(makeResponse('1人の少女、青い空'))
      await pendingPromise
    })

    expect(result.current.status).toBe('success')
    expect(result.current.translatedText).toBe('1人の少女、青い空')
    expect(result.current.isLoading).toBe(false)
  })

  it('[REQ-434/AC-12] discards stale responses and stale errors arriving after newer prompt changes', async () => {
    const first = createDeferred<PromptTranslateResponse>()
    const second = createDeferred<PromptTranslateResponse>()
    vi.spyOn(translateApi, 'translatePrompt')
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    const { result } = renderHook(() => useFieldTranslation())

    let p1!: Promise<void>
    let p2!: Promise<void>
    act(() => {
      p1 = result.current.translate('first prompt')
      p2 = result.current.translate('second prompt')
    })

    await act(async () => {
      second.resolve(makeResponse('2番目の訳'))
      await p2
    })

    expect(result.current.status).toBe('success')
    expect(result.current.translatedText).toBe('2番目の訳')

    await act(async () => {
      first.resolve(makeResponse('古い1番目の訳'))
      await p1
    })

    expect(result.current.status).toBe('success')
    expect(result.current.translatedText).toBe('2番目の訳')
    expect(result.current.sourceText).toBe('second prompt')
  })

  it('[REQ-434/AC-12] transitions to empty status when API returns whitespace/empty translated_prompt', async () => {
    vi.spyOn(translateApi, 'translatePrompt').mockResolvedValueOnce(makeResponse('   '))

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('unknown_token')
    })

    expect(result.current.status).toBe('empty')
    expect(result.current.errorMessage).toBe('和訳を取得できませんでした（空の応答）')
    expect(result.current.isLoading).toBe(false)
  })

  it('[REQ-434/AC-12] transitions to error status with message when API rejects', async () => {
    vi.spyOn(translateApi, 'translatePrompt').mockRejectedValueOnce(new Error('HTTP 502 Bad Gateway'))

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('1girl')
    })

    expect(result.current.status).toBe('error')
    expect(result.current.errorMessage).toBe('HTTP 502 Bad Gateway')
    expect(result.current.isLoading).toBe(false)
  })

  it('[REQ-434/AC-12] falls back to default Japanese error message when error has no message', async () => {
    vi.spyOn(translateApi, 'translatePrompt').mockRejectedValueOnce({})

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('1girl')
    })

    expect(result.current.status).toBe('error')
    expect(result.current.errorMessage).toBe('和訳の取得に失敗しました')
    expect(result.current.isLoading).toBe(false)
  })

  it('[REQ-434/AC-12] times out after 10s by default and ignores late response', async () => {
    vi.useFakeTimers()
    const deferred = createDeferred<PromptTranslateResponse>()
    vi.spyOn(translateApi, 'translatePrompt').mockReturnValueOnce(deferred.promise)

    const { result } = renderHook(() => useFieldTranslation())

    let translatePromise!: Promise<void>
    act(() => {
      translatePromise = result.current.translate('slow prompt')
    })

    expect(result.current.status).toBe('loading')

    await act(async () => {
      vi.advanceTimersByTime(10_000)
    })

    expect(result.current.status).toBe('timeout')
    expect(result.current.errorMessage).toBe('和訳の取得がタイムアウトしました')
    expect(result.current.isLoading).toBe(false)

    await act(async () => {
      deferred.resolve(makeResponse('遅れて到着した訳'))
      await translatePromise
    })

    expect(result.current.status).toBe('timeout')
    expect(result.current.translatedText).toBe('')
  })

  it('[REQ-434/AC-12] skips duplicate API calls when text matches last successful prompt unless force=true', async () => {
    const spy = vi
      .spyOn(translateApi, 'translatePrompt')
      .mockResolvedValueOnce(makeResponse('1人の少女'))
      .mockResolvedValueOnce(makeResponse('1人の少女 (再取得)'))

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('1girl')
    })
    await act(async () => {
      await result.current.translate('1girl')
    })

    expect(spy).toHaveBeenCalledTimes(1)

    await act(async () => {
      await result.current.translate('1girl', { force: true })
    })

    expect(spy).toHaveBeenCalledTimes(2)
    expect(result.current.translatedText).toBe('1人の少女 (再取得)')
  })

  it('[REQ-434/AC-12] retry forces re-translation of sourceText and reset invalidates pending request', async () => {
    const pending = createDeferred<PromptTranslateResponse>()
    const spy = vi
      .spyOn(translateApi, 'translatePrompt')
      .mockRejectedValueOnce(new Error('一時エラー'))
      .mockResolvedValueOnce(makeResponse('再試行成功'))
      .mockReturnValueOnce(pending.promise)

    const { result } = renderHook(() => useFieldTranslation())

    await act(async () => {
      await result.current.translate('retry target')
    })
    expect(result.current.status).toBe('error')

    await act(async () => {
      await result.current.retry()
    })
    expect(spy).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('success')
    expect(result.current.translatedText).toBe('再試行成功')

    let thirdPromise!: Promise<void>
    act(() => {
      thirdPromise = result.current.translate('another prompt')
    })
    expect(result.current.isLoading).toBe(true)

    act(() => {
      result.current.reset()
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.translatedText).toBe('')
    expect(result.current.sourceText).toBe('')
    expect(result.current.isLoading).toBe(false)

    await act(async () => {
      pending.resolve(makeResponse('破棄されるべき訳'))
      await thirdPromise
    })
    expect(result.current.status).toBe('idle')
    expect(result.current.translatedText).toBe('')
  })
})
