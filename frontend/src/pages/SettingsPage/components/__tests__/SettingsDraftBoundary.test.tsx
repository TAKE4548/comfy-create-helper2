import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider, useLocation, useNavigate } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { server } from '../../../../test/mocks/server'
import { LlmSettingsSection } from '../LlmSettingsSection'
import { TranslationSettingsSection } from '../TranslationSettingsSection'
import { SettingsDraftBoundary } from '../SettingsDraftBoundary'
import { useSettingsDraftRegistration, type SettingsDraftRisk } from '../../context/SettingsDraftContext'

const clean: SettingsDraftRisk = { dirty: false, invalid: false, failed: false, queued: false, inFlight: false }

function SettingsProbe({ risk = { ...clean, dirty: true }, controls = { cancelQueued: () => {}, discardLocal: () => {} } }: {
  risk?: SettingsDraftRisk
  controls?: { cancelQueued: () => void; discardLocal: () => void }
}) {
  const navigate = useNavigate()
  const registration = useSettingsDraftRegistration('prompt', controls)
  const [draft, setDraft] = useState('original')
  return <>
    <output data-testid="draft">{draft}</output>
    <button onClick={() => { setDraft('changed'); registration.update(risk) }}>edit</button>
    <button onClick={() => registration.update(risk)}>set risk</button>
    <button onClick={() => { registration.update({ ...clean, dirty: true }); navigate('/other') }}>edit and leave same turn</button>
    <button onClick={() => navigate('/other')}>leave route</button>
    <button onClick={() => navigate('/other?latest=1', { replace: true })}>replace route</button>
    <button onClick={() => navigate(-1)}>back</button>
    <button onClick={() => navigate('/settings/?tab=advanced#vram')}>same settings</button>
    <button onClick={() => registration.update({ ...clean })}>save finished</button>
    <button onClick={() => registration.update({ ...clean, failed: true })}>save failed</button>
  </>
}

function OtherRoute() {
  const location = useLocation()
  return <div>other route {location.search}</div>
}

function renderRouter({ initialEntries = ['/settings'], risk, controls }: {
  initialEntries?: string[]
  risk?: SettingsDraftRisk
  controls?: { cancelQueued: () => void; discardLocal: () => void }
} = {}) {
  const router = createMemoryRouter([
    { path: '/settings', element: <SettingsDraftBoundary><SettingsProbe risk={risk} controls={controls} /></SettingsDraftBoundary> },
    { path: '/other', element: <OtherRoute /> },
  ], { initialEntries })
  return render(<RouterProvider router={router} />)
}

describe('SettingsDraftBoundary', () => {
  it('[REQ-381/AC-7] blocks a dirty route exit and Cancel preserves the current Settings screen', async () => {
    renderRouter()
    fireEvent.click(screen.getByText('edit'))
    fireEvent.click(screen.getByText('leave route'))

    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
    fireEvent.click(screen.getByText('キャンセル'))
    await waitFor(() => expect(screen.queryByText('other route')).toBeNull())
    expect(screen.getByText('edit')).toBeTruthy()
    expect(screen.getByTestId('draft').textContent).toBe('changed')
  })

  it.each(['dirty', 'invalid', 'failed', 'queued', 'inFlight'] as const)('[REQ-381/AC-7] blocks when %s is set', async (flag) => {
    renderRouter({ risk: { ...clean, [flag]: true } })
    fireEvent.click(screen.getByText('set risk'))
    fireEvent.click(screen.getByText('leave route'))
    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
  })

  it('[REQ-381/AC-7] allows same Settings hash/query navigation and clean exits', async () => {
    const { unmount } = renderRouter()
    fireEvent.click(screen.getByText('same settings'))
    expect(screen.queryByText('設定に未保存の変更があります')).toBeNull()
    unmount()
    renderRouter({ risk: clean })
    fireEvent.click(screen.getByText('leave route'))
    expect(await screen.findByText('other route')).toBeTruthy()
  })

  it.each(['save finished', 'save failed'])('[REQ-381/AC-7] keeps Leave disabled during persistence and does not auto-navigate after %s', async (settleAction) => {
    renderRouter({ risk: { ...clean, inFlight: true } })
    fireEvent.click(screen.getByText('set risk'))
    fireEvent.click(screen.getByText('leave route'))
    const leave = await screen.findByText('変更を破棄して移動') as HTMLButtonElement
    expect(leave.disabled).toBe(true)
    expect(screen.getByText('保存処理の完了を待っています')).toBeTruthy()
    fireEvent.click(screen.getByText(settleAction))
    await waitFor(() => expect(leave.disabled).toBe(false))
    expect(screen.queryByText('other route')).toBeNull()
    fireEvent.click(leave)
    expect(await screen.findByText('other route')).toBeTruthy()
  })

  it.each(['leave route', 'replace route', 'back'])('[REQ-381/AC-7] blocks %s navigation', async (action) => {
    renderRouter({ initialEntries: action === 'back' ? ['/other', '/settings'] : ['/settings'] })
    fireEvent.click(screen.getByText('edit'))
    fireEvent.click(screen.getByText(action))
    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
  })

  it('[REQ-381/AC-7] blocks navigation when draft update and navigate happen in the same event', async () => {
    renderRouter()
    fireEvent.click(screen.getByText('edit and leave same turn'))
    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
  })

  it('[REQ-381/AC-7] invokes queue cancellation and local discard once on explicit Leave', async () => {
    const controls = { cancelQueued: vi.fn(), discardLocal: vi.fn() }
    renderRouter({ risk: { ...clean, queued: true }, controls })
    fireEvent.click(screen.getByText('set risk'))
    fireEvent.click(screen.getByText('leave route'))
    fireEvent.click(await screen.findByText('変更を破棄して移動'))
    expect(await screen.findByText('other route')).toBeTruthy()
    expect(controls.cancelQueued).toHaveBeenCalledTimes(1)
    expect(controls.discardLocal).toHaveBeenCalledTimes(1)
  })

  it('[REQ-381/AC-7] registers beforeunload only while risky and removes it on unmount', () => {
    const { unmount } = renderRouter({ risk: { ...clean, dirty: true } })
    fireEvent.click(screen.getByText('set risk'))
    const activeEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(activeEvent)
    expect(activeEvent.defaultPrevented).toBe(true)
    unmount()
    const removedEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(removedEvent)
    expect(removedEvent.defaultPrevented).toBe(false)
  })

  it('[REQ-381/AC-7] treats a trailing-slash Settings route as protected', async () => {
    renderRouter({ initialEntries: ['/settings/'] })
    fireEvent.click(screen.getByText('edit'))
    fireEvent.click(screen.getByText('leave route'))
    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
  })

  it('[REQ-381/AC-7] preserves the draft and uses the latest destination after repeated navigation', async () => {
    renderRouter()
    fireEvent.click(screen.getByText('edit'))
    fireEvent.click(screen.getByText('leave route'))
    expect(await screen.findByText('設定に未保存の変更があります')).toBeTruthy()
    fireEvent.click(screen.getByText('replace route'))
    expect(screen.getByTestId('draft').textContent).toBe('changed')
    fireEvent.click(screen.getByText('変更を破棄して移動'))
    expect(await screen.findByText('other route ?latest=1')).toBeTruthy()
  })
})

describe('SettingsDraftBoundary transport integration', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => {
    cleanup()
    server.resetHandlers()
    vi.unstubAllGlobals()
  })
  afterAll(() => server.close())

  function stubMatchMedia(mobile: boolean) {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: mobile && query.includes('max-width'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))
  }

  function basePromptRecords() {
    return [
      { id: 1, key: 'audit_interference', content: '基準プロンプト', description: null, updated_at: '2026-01-01T00:00:00Z' },
      { id: 2, key: 'translation_provider', content: 'fugumt', description: null, updated_at: '2026-01-01T00:00:00Z' },
      { id: 3, key: 'translation_debounce', content: '500', description: null, updated_at: '2026-01-01T00:00:00Z' },
      { id: 4, key: 'translation_api_key', content: '', description: null, updated_at: '2026-01-01T00:00:00Z' },
      { id: 5, key: 'translation_api_url', content: '', description: null, updated_at: '2026-01-01T00:00:00Z' },
    ]
  }

  it('[REQ-381/AC-8] 375px: prompt and translation drafts wait for explicit Save', async () => {
    stubMatchMedia(true)
    const putCalls: Array<{ key: string; body: unknown }> = []
    const records = basePromptRecords()
    server.use(
      http.get('/api/llm-prompts', () => HttpResponse.json(records)),
      http.get('/api/llm-prompts/models', () => HttpResponse.json(['test-model'])),
      http.get('/api/llm-prompts/current-model', () => HttpResponse.json({ id: 99, key: 'current-model', content: 'test-model', description: null, updated_at: '2026-01-01T00:00:00Z' })),
      http.get('/api/translate/stats', () => HttpResponse.json({ cached_entries_count: 0 })),
      http.get('/api/translate/dictionary', () => HttpResponse.json({ rules: [] })),
      http.put('/api/llm-prompts/:key', async ({ params, request }) => {
        const body = await request.json() as { content: string }
        const key = String(params.key)
        putCalls.push({ key, body })
        const existing = records.find((r) => r.key === key)
        if (existing) existing.content = body.content
        return HttpResponse.json({ id: 1, key, content: body.content, description: null, updated_at: '2026-01-01T00:00:00Z' })
      }),
    )
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    const router = createMemoryRouter([
      {
        path: '/settings',
        element: (
          <SettingsDraftBoundary>
            <LlmSettingsSection
              group="prompt"
              isExpandedModel
              isExpandedPrompts
              isExpandedParams={false}
              onToggleModel={vi.fn()}
              onTogglePrompts={vi.fn()}
              onToggleParams={vi.fn()}
            />
            <TranslationSettingsSection isExpanded onToggle={vi.fn()} />
          </SettingsDraftBoundary>
        ),
      },
      { path: '/other', element: <div>other</div> },
    ], { initialEntries: ['/settings#prompt'] })
    render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)

    const select = await waitFor(() => {
      const el = document.getElementById('prompt-type-select') as HTMLSelectElement | null
      expect(el).not.toBeNull()
      return el!
    })
    fireEvent.change(select, { target: { value: 'audit_interference' } })
    const content = await waitFor(() => {
      const el = document.getElementById('prompt-content-audit_interference') as HTMLTextAreaElement | null
      expect(el).not.toBeNull()
      return el!
    })
    fireEvent.change(content, { target: { value: '編集済みプロンプト' } })
    expect(putCalls).toHaveLength(0)

    fireEvent.click(document.getElementById('prompt-save-audit_interference') as HTMLButtonElement)
    await waitFor(() => expect(putCalls.filter((c) => c.key === 'audit_interference')).toHaveLength(1))
    expect(putCalls.find((c) => c.key === 'audit_interference')?.body).toEqual({ content: '編集済みプロンプト' })

    const googleRadio = document.querySelector('input[type="radio"][name="provider"][value="google_cloud"]') as HTMLInputElement
    fireEvent.click(googleRadio)
    fireEvent.change(screen.getByPlaceholderText('AIzaSy...'), { target: { value: 'fixture-only-key' } })
    fireEvent.change(screen.getByPlaceholderText('https://api-free.deepl.com/v2/translate (省略時は自動判別)'), {
      target: { value: 'https://fixture.invalid/translate' },
    })
    expect(putCalls).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: '設定を保存' }))
    await waitFor(() => expect(putCalls.filter((c) => c.key === 'translation_provider')).toHaveLength(1))
    expect(putCalls.filter((c) => c.key.startsWith('translation_'))).toHaveLength(3)
  })

  for (const outcome of [{ status: 200, label: 'success' }, { status: 503, label: 'failure' }]) {
    it(`[REQ-381/AC-12] in-flight Save ${outcome.label} keeps Leave disabled until settle without auto-navigation`, async () => {
      stubMatchMedia(false)
      let requestStarted!: () => void
      let releaseRequest!: () => void
      const started = new Promise<void>((resolve) => { requestStarted = resolve })
      const gate = new Promise<void>((resolve) => { releaseRequest = resolve })
      server.use(
        http.get('/api/llm-prompts', () => HttpResponse.json(basePromptRecords())),
        http.get('/api/llm-prompts/models', () => HttpResponse.json(['test-model'])),
        http.get('/api/llm-prompts/current-model', () => HttpResponse.json({ id: 99, key: 'current-model', content: 'test-model', description: null, updated_at: '2026-01-01T00:00:00Z' })),
        http.put('/api/llm-prompts/audit_interference', async () => {
          requestStarted()
          await gate
          if (outcome.status === 200) {
            return HttpResponse.json({
              id: 1,
              key: 'audit_interference',
              content: `inflight ${outcome.label}`,
              description: null,
              updated_at: '2026-01-01T00:00:00Z',
            })
          }
          return HttpResponse.json({ detail: 'temporary failure' }, { status: 503 })
        }),
      )

      const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
      const router = createMemoryRouter([
        {
          path: '/settings',
          element: (
            <SettingsDraftBoundary>
              <LlmSettingsSection
                group="prompt"
                isExpandedModel
                isExpandedPrompts
                isExpandedParams={false}
                onToggleModel={vi.fn()}
                onTogglePrompts={vi.fn()}
                onToggleParams={vi.fn()}
              />
            </SettingsDraftBoundary>
          ),
        },
        { path: '/history', element: <div>History route</div> },
      ], { initialEntries: ['/settings#prompt'] })
      render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)

      const content = await waitFor(() => {
        const el = document.getElementById('prompt-content-audit_interference') as HTMLTextAreaElement | null
        expect(el).not.toBeNull()
        return el!
      })
      fireEvent.change(content, { target: { value: `inflight ${outcome.label}` } })
      fireEvent.click(document.getElementById('prompt-save-audit_interference') as HTMLButtonElement)
      await started

      await act(async () => { await router.navigate('/history') })
      const guard = await screen.findByRole('dialog', { name: '未保存の設定' })
      const leave = within(guard).getByRole('button', { name: '変更を破棄して移動' })
      expect(leave).toBeDisabled()

      await act(async () => { releaseRequest() })
      await waitFor(() => expect(leave).toBeEnabled())
      if (outcome.status === 200) {
        await waitFor(() => expect(document.getElementById('prompt-save-audit_interference')).toHaveTextContent(/保存済み|保存しました/))
      } else {
        expect(await screen.findByRole('alert')).toBeVisible()
      }
      expect(router.state.location.pathname).toBe('/settings')
      expect(screen.queryByText('History route')).toBeNull()
    })
  }
})
