import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { StrictMode } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { server } from '../../../../test/mocks/server'
import { BubbleDetectionSection } from '../../components/BubbleDetectionSection'
import {
  SettingsDraftProvider,
  useSettingsDraftRegistration,
  useSettingsDraftSnapshot,
  type SettingsDraftRisk,
} from '../SettingsDraftContext'

const clean: SettingsDraftRisk = { dirty: false, invalid: false, failed: false, queued: false, inFlight: false }

function DraftProbe({ resourceId }: { resourceId: string }) {
  const registration = useSettingsDraftRegistration(resourceId, {
    cancelQueued: () => {},
    discardLocal: () => {},
  })
  return (
    <>
      <button onClick={() => registration.update({ ...clean, dirty: true })}>dirty {resourceId}</button>
      <button onClick={() => registration.clear()}>clear {resourceId}</button>
    </>
  )
}

function Snapshot() {
  const snapshot = useSettingsDraftSnapshot()
  return <output data-testid="risk">{Object.values(snapshot.risk).map(String).join(':')}:{snapshot.entries.length}</output>
}

describe('SettingsDraftProvider', () => {
  it('[REQ-381/AC-7] aggregates registered draft risk without retaining values', () => {
    render(
      <StrictMode><SettingsDraftProvider>
        <DraftProbe resourceId="first" />
        <DraftProbe resourceId="second" />
        <Snapshot />
      </SettingsDraftProvider></StrictMode>,
    )

    expect(screen.getByTestId('risk').textContent).toBe('false:false:false:false:false:2')
    fireEvent.click(screen.getByText('dirty first'))
    expect(screen.getByTestId('risk').textContent).toBe('true:false:false:false:false:2')
    fireEvent.click(screen.getByText('clear first'))
    expect(screen.getByTestId('risk').textContent).toBe('false:false:false:false:false:2')
    fireEvent.click(screen.getByText('dirty first'))
    expect(screen.getByTestId('risk').textContent).toBe('true:false:false:false:false:2')
  })
})

describe('SettingsDraftProvider resize preservation', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => {
    cleanup()
    server.resetHandlers()
    vi.unstubAllGlobals()
  })
  afterAll(() => server.close())

  it('[REQ-381/AC-12] 767/768: resize preserves numeric draft without saving', async () => {
    let isMobile = true
    const listeners = new Set<(event: MediaQueryListEvent) => void>()
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      get matches() { return query.includes('max-width') ? isMobile : false },
      media: query,
      onchange: null,
      addEventListener: vi.fn((_t: string, cb: (event: MediaQueryListEvent) => void) => listeners.add(cb)),
      removeEventListener: vi.fn((_t: string, cb: (event: MediaQueryListEvent) => void) => listeners.delete(cb)),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))

    const putBodies: Array<{ key: string; content: string }> = []
    server.use(
      http.get('/api/llm-prompts', () => HttpResponse.json([
        { id: 1, key: 'bubble_detection_params', content: JSON.stringify({ min_area: 1000, min_brightness: 150 }), description: null, updated_at: '2026-01-01T00:00:00Z' },
      ])),
      http.get('/api/snapshots', () => HttpResponse.json([])),
      http.put('/api/llm-prompts/:key', async ({ params, request }) => {
        const body = await request.json() as { content: string }
        putBodies.push({ key: String(params.key), content: body.content })
        return HttpResponse.json({ id: 1, key: String(params.key), content: body.content, description: null, updated_at: '2026-01-01T00:00:00Z' })
      }),
    )

    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <SettingsDraftProvider>
          <BubbleDetectionSection isExpanded onToggle={vi.fn()} />
        </SettingsDraftProvider>
      </QueryClientProvider>,
    )

    const area = await screen.findByRole('spinbutton', { name: '最小面積 (min_area: 画素数)' })
    fireEvent.change(area, { target: { value: '1250' } })

    act(() => {
      isMobile = false
      listeners.forEach((cb) => cb({ matches: false } as MediaQueryListEvent))
      window.dispatchEvent(new Event('resize'))
    })

    expect(area).toHaveValue(1250)
    expect(putBodies).toHaveLength(0)

    const save = screen.getByRole('button', { name: /保存/ })
    expect(save).toBeVisible()
    fireEvent.click(save)

    await screen.findByText('設定を保存しました')
    expect(putBodies).toHaveLength(1)
    expect(putBodies[0].key).toBe('bubble_detection_params')
    expect(JSON.parse(putBodies[0].content)).toMatchObject({ min_area: 1250 })
  })
})
