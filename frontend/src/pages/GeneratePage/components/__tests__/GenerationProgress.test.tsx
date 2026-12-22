import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DesktopLayout } from '../DesktopLayout'
import { MobileLayout } from '../MobileLayout'
import { useGenerationStore } from '../../../../store/useGenerationStore'
import type { GenerationSnapshot, JobView } from '../../../../utils/generationSelectors'

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useLocation: () => ({ pathname: '/' }),
}))
vi.mock('../../../api/client', () => ({
  api: { workflows: { get: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) },
    bypassProfiles: { list: vi.fn().mockResolvedValue([]) } },
}))

const fn = () => vi.fn()
const makeState = (overrides: Record<string, unknown> = {}) => ({
  isConnected: true, isGenerating: false, progress: null, previewImage: null, activeClientId: 'session-a', clientId: 'session-a',
  selectedWorkflowId: 1, setSelectedWorkflowId: fn(), paramValues: {}, setParamValues: fn(), batchSize: 1,
  setBatchSize: fn(), seedMode: 'random', setSeedMode: fn(), seed: 1, setSeed: fn(), selectedImg: null, setSelectedImg: fn(),
  appliedAssets: {}, addAppliedAsset: fn(), toggleAppliedAsset: fn(), removeAppliedAsset: fn(), activeBatch: null,
  sets: [], activeSetId: 'default', removeSet: fn(), toggleSetChecked: fn(), openPresetIds: [], undo: fn(), redo: fn(), canUndo: false, canRedo: false,
  setRescanOpen: fn(), selectedMasters: {}, setSelectedMasters: fn(), openAddAssetRole: null, setOpenAddAssetRole: fn(),
  isSettingsOpen: false, setIsSettingsOpen: fn(), localComfyUrl: 'http://localhost:8188', setLocalComfyUrl: fn(), setComfyUrl: fn(),
  setIsJobModalOpen: fn(), setIsPresetManagerOpen: fn(), setWorkflowManageMode: fn(), baseModels: [], updateWorkflowBaseModelMutation: { mutate: fn() },
  workflows: [{ id: 1, name: 'Workflow', target_base_model_id: 'sdxl' }], workflow: { id: 1, name: 'Workflow', json_body: '{}', mappings: [] },
  mappingMasters: [], loras: [], paramTypeMasters: [], tagSets: [], presets: [], comfyObjectInfo: null, displayImages: [], sortedDisplayImages: [],
  getSetNameForImage: fn(), sortedSnapshots: [], isMultiSelectMode: false, selectedIds: new Set(), handleItemClick: fn(), getLongPressHandlers: fn(() => ({})),
  isSelected: fn(() => false), exitMultiSelectMode: fn(), selectAll: fn(), clearSelection: fn(), handlePrevImg: fn(), handleNextImg: fn(),
  auditOpen: false, setAuditOpen: fn(), auditIntent: '', setAuditIntent: fn(), auditTypes: [], setAuditTypes: fn(), auditResult: null, auditStatus: 'idle', runAudit: { mutate: fn() },
  dragOver: false, handleFileSelect: fn(), handleDragOver: fn(), handleDragLeave: fn(), handleDrop: fn(), isGeneratingHere: false,
  isOtherSessionGenerating: false, allQueueCount: 0, totalQueueCount: 0, showStrip: false, invalidMappings: [], textMappings: [], paramMappings: [],
  handleLoadSnapshot: fn(), handleUpdateMapping: fn(), handleOpenModalPreview: fn(), handleGenerateSets: fn(), getIsRoleCollapsed: fn(() => false),
  setRoleCollapsed: fn(), handleSaveDefaultParams: fn(), handleResetDefaultParams: fn(), setIsSaveModalOpen: fn(), updateWorkflowMutation: { mutate: fn() },
  saveDefaultParamsMutation: { mutate: fn() }, isAnimaMode: false, setIsAnimaMode: fn(), promptTranslation: {
    isOpen: false, activeRole: null, mode: 'prompt', sourceText: '', translatedText: '', meta: null, isTranslating: false, error: null,
    openTranslation: fn(), closeTranslation: fn(), setMode: fn(), setSourceText: fn(), executeTranslate: fn(), applyToPrompt: fn(),
  },
  ...overrides,
})

const job = (overrides: Partial<JobView>): JobView => ({
  job_id: 'job', request_id: 'request', prompt_id: null, session_id: 'session-a', scope: 'normal', batch_id: 'batch', normal_group_id: 'group',
  project_id: null, status: 'queued', started_at: null, finished_at: null, node: null, outputs: [], failure: null, ...overrides,
})
const snapshot = (jobs: JobView[]): GenerationSnapshot => ({
  version: 1, epoch: 'epoch', revision: 1, normal_group_id: 'group', jobs, batches: [],
  upstream: { http_ready: true, ws_connected: true, failure_since: null },
})

function setManagedState(value: GenerationSnapshot | null, extras: Record<string, unknown> = {}) {
  useGenerationStore.setState({ generationSnapshot: value, generationSyncIssue: null, generationSyncing: false, filterOwnSession: false, clientId: 'session-a', ...extras } as never)
}

function renderGroupedDesktop(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['stage-masters'], [])
  client.setQueryData(['mapping-masters'], [])
  return render(ui, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> })
}

function renderBoth(state: ReturnType<typeof makeState>) {
  const desktop = renderGroupedDesktop(<DesktopLayout state={state as never} />)
  const mobile = render(<MobileLayout state={state as never} />)
  return { desktop, mobile }
}

afterEach(() => { cleanup(); setManagedState(null, { generationStartTime: null }); vi.restoreAllMocks(); vi.useRealTimers() })

describe('REQ-333 progress bars use managed snapshots on desktop and mobile', () => {
  it('shows integer percentages while preserving fractional overall and node bar widths', () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-10T12:00:00Z'))
    const jobs = [
      job({ job_id: 'success-1', status: 'succeeded' }), job({ job_id: 'failed', status: 'failed' }),
      job({ job_id: 'run', status: 'running', started_at: '2026-10-10T00:00:00Z', node: { id: 'sampler', name: 'Sampler', value: 1, max: 3 } }),
      ...Array.from({ length: 2 }, (_, index) => job({ job_id: `queued-${index}` })),
      job({ job_id: 'studio', scope: 'studio', normal_group_id: null, batch_id: 'studio', status: 'running', node: { id: 'bad', name: 'STUDIO-LEAK', value: 99, max: 100 } }),
    ]
    setManagedState(snapshot(jobs), { nodeProgress: { percentage: 99 }, currentNode: { id: 'bad', name: 'STORE-LEAK' }, generationStartTime: Date.now() })
    const { desktop, mobile } = renderBoth(makeState({ isGeneratingHere: true, isOtherSessionGenerating: true }))
    expect(within(desktop.container).getByText('全体進捗: 2/5 枚目')).toBeInTheDocument()
    expect(within(desktop.container).getByText('47%')).toBeInTheDocument()
    expect(within(desktop.container).getByText('実行中: Sampler')).toBeInTheDocument()
    expect(within(desktop.container).getByText('33%')).toBeInTheDocument()
    expect(within(mobile.container).getByTestId('mobile-overall-progress-text')).toHaveTextContent('3/5')
    expect(within(mobile.container).getByTestId('mobile-progress-line')).toHaveTextContent('Sampler')
    expect(within(mobile.container).getByText('33%')).toBeInTheDocument()
    expect(screen.queryByText(/STUDIO-LEAK|STORE-LEAK/)).toBeNull()
    expect(screen.getByText('経過時間: 43200秒')).toBeTruthy()
    expect(screen.getByText('経過: 43200秒')).toBeTruthy()
    expect(desktop.container.querySelector('.bg-blue-500')?.getAttribute('style')).toContain('33.33333333333333%')
    expect(desktop.container.querySelector('.bg-accent-green.progress-shimmer')?.getAttribute('style')).toContain('46.666666666666664%')
    expect(within(mobile.container).getByTestId('mobile-running-job-progress-bar').getAttribute('style')).toContain('33.33333333333333%')
    expect(mobile.container.querySelector('.bg-blue-500')).toBeNull()
    expect(within(within(mobile.container).getByTestId('mobile-progress-section')).queryByRole('progressbar')).toBeNull()
  })

  it('keeps Studio waits separate, uses session-only waits only when filtered, and keeps idle widths finite', () => {
    const studioWait = snapshot([
      job({ job_id: 'normal-queued' }),
      ...Array.from({ length: 8 }, (_, index) => job({ job_id: `studio-${index}`, scope: 'studio', normal_group_id: null, batch_id: 'studio', status: 'running', node: { id: 's', name: 'Studio Node', value: 5, max: 10 } })),
    ])
    setManagedState(studioWait)
    const studioRendered = renderBoth(makeState())
    expect(within(studioRendered.desktop.container).getByText('全体進捗: 0/1 枚目')).toBeInTheDocument()
    expect(within(studioRendered.desktop.container).getByText('実行中: Studio 待機中 (8)')).toBeInTheDocument()
    expect(within(studioRendered.mobile.container).getByTestId('mobile-overall-progress-text')).toHaveTextContent('1/1')
    expect(within(studioRendered.mobile.container).getByTestId('mobile-progress-line')).toHaveTextContent('Studio 待機中 (8)')
    expect(screen.queryByText(/Studio Node/)).toBeNull()
    cleanup()

    const sessionWait = snapshot([
      job({ job_id: 'own-queued', session_id: 'session-a' }),
      job({ job_id: 'other-1', session_id: 'session-b', status: 'running', node: { id: 'n', name: 'Other Node', value: 1, max: 3 } }),
      job({ job_id: 'other-2', session_id: 'session-b', status: 'queued' }),
    ])
    setManagedState(sessionWait, { filterOwnSession: true })
    renderBoth(makeState())
    expect(screen.getAllByText(/他セッションで生成中 \(2\)/)).toHaveLength(2)
    expect(screen.queryByText('実行中: Other Node')).toBeNull()
    cleanup()

    setManagedState(snapshot([
      job({ job_id: 'foreign-1', session_id: 'session-b', status: 'running' }),
      job({ job_id: 'foreign-2', session_id: 'session-b', status: 'queued' }),
    ]), { filterOwnSession: true })
    renderBoth(makeState())
    expect(screen.queryByText(/他セッションで生成中/)).toBeNull()
    expect(screen.getAllByText('Ready')).toHaveLength(2)
    cleanup()

    setManagedState(sessionWait, { filterOwnSession: false })
    const { desktop, mobile } = renderBoth(makeState())
    expect(within(desktop.container).getByText('全体進捗: 0/3 枚目')).toBeInTheDocument()
    expect(within(desktop.container).getByText('実行中: Other Node')).toBeInTheDocument()
    expect(within(desktop.container).getByText('33%')).toBeInTheDocument()
    expect(desktop.container.querySelector('.bg-blue-500')?.getAttribute('style')).toContain('33.33333333333333%')
    expect(within(mobile.container).getByTestId('mobile-overall-progress-text')).toHaveTextContent('1/3')
    expect(within(mobile.container).getByTestId('mobile-progress-line')).toHaveTextContent('Other Node')
    expect(within(mobile.container).getByText('33%')).toBeInTheDocument()
    expect(within(mobile.container).getByTestId('mobile-running-job-progress-bar').getAttribute('style')).toContain('33.33333333333333%')
    cleanup()

    setManagedState(snapshot([job({ job_id: 'cancelled', status: 'cancelled' })]))
    const idle = renderBoth(makeState())
    expect(idle.desktop.container.querySelector('[style*="width: 0%"]')).toBeTruthy()
    expect(within(idle.mobile.container).queryByTestId('mobile-running-job-progress-bar')).toBeNull()
    expect(within(idle.mobile.container).getByTestId('mobile-progress-section').querySelector('[style*="width: 0%"]')).toBeNull()
  })

  it('preserves last visible progress while reporting sync issue and keeps legacy no-snapshot fallback', () => {
    setManagedState(snapshot([job({ job_id: 'run', status: 'running', node: { id: 'n', name: 'Managed Node', value: 1, max: 4 } })]), {
      generationSyncIssue: { kind: 'error', message: '再同期に失敗しました' },
    })
    const { desktop, mobile } = renderBoth(makeState({ isGeneratingHere: true, progress: { percentage: 30 } }))
    expect(screen.getAllByText(/再同期に失敗しました/)).toHaveLength(2)
    expect(within(desktop.container).getByText('全体進捗: 0/1 枚目')).toBeInTheDocument()
    expect(within(desktop.container).getAllByText('25%')).toHaveLength(2)
    expect(within(mobile.container).getByTestId('mobile-overall-progress-text')).toHaveTextContent('1/1')
    expect(within(mobile.container).getByText('25%')).toBeInTheDocument()
    cleanup()

    setManagedState(null)
    const legacy = renderBoth(makeState({ isGeneratingHere: true, progress: { percentage: 30 } }))
    expect(within(legacy.desktop.container).getByText('30%')).toBeInTheDocument()
    expect(within(legacy.mobile.container).getByTestId('mobile-running-job-progress-bar')).toBeInTheDocument()
    expect(desktop.container).toBeDefined()
    expect(mobile.container).toBeDefined()
  })

  it('keeps queue, generate, and snapshot actions in the right action bar with unknown timing labels', () => {
    const runningJob = job({ job_id: 'running', status: 'running', node: { id: 'node', name: 'Sampler', value: 1, max: 4 } })
    setManagedState(snapshot([runningJob]), { generationStartTime: null, nodeProgress: { percentage: 25 } })
    const state = makeState({ totalQueueCount: 4, allQueueCount: 6 })
    localStorage.clear()
    const originalWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 })
    const view = renderGroupedDesktop(<DesktopLayout state={state as never} />)
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })

    expect(view.container.querySelector('#desktop-action-bar')).toBeInTheDocument()
    expect(view.container.querySelector('[style="width: 330px;"]')).toBeInTheDocument()
    expect(view.container.querySelector('#workflow-actions-btn')).toBeInTheDocument()
    expect(view.container.querySelectorAll('#generate-btn')).toHaveLength(1)
    expect(view.container.querySelectorAll('#save-snapshot-btn')).toHaveLength(1)
    expect(view.container.querySelectorAll('.bg-accent-green.progress-shimmer')).toHaveLength(1)
    expect(view.container.querySelectorAll('.bg-blue-500.progress-shimmer')).toHaveLength(1)
    expect(screen.getByText('経過時間: 未取得')).toBeInTheDocument()
    expect(screen.getByText('残り約: 未取得')).toBeInTheDocument()

    const queueButton = screen.getByRole('button', { name: 'ジョブキュー一覧・管理を開く' })
    expect(queueButton).toHaveAttribute('title', 'ジョブキュー一覧・管理を開く')
    expect(queueButton).toHaveTextContent('Queue: 4')
    fireEvent.click(queueButton)
    expect(state.setIsJobModalOpen).toHaveBeenCalledTimes(1)

    fireEvent.click(view.container.querySelector('#generate-btn') as HTMLElement)
    expect(state.handleGenerateSets).toHaveBeenCalledTimes(1)

    const saveButton = view.container.querySelector('#save-snapshot-btn') as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)
    view.rerender(<DesktopLayout state={{ ...state, selectedImg: '/image.png' } as never} />)
    const enabledSaveButton = view.container.querySelector('#save-snapshot-btn') as HTMLButtonElement
    expect(enabledSaveButton.disabled).toBe(false)
    fireEvent.click(enabledSaveButton)
    expect(state.setIsSaveModalOpen).toHaveBeenCalledTimes(1)
  })

  it('computes remaining seconds from the managed running-job start time and progress', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-10T12:00:00Z'))
    setManagedState(snapshot([
      job({
        job_id: 'known-eta',
        status: 'running',
        started_at: '2026-10-10T11:59:30Z',
        node: { id: 'node', name: 'Sampler', value: 1, max: 2 },
      }),
    ]), { generationStartTime: null })

    const { desktop, mobile } = renderBoth(makeState({ isGeneratingHere: true }))

    expect(desktop.container).toHaveTextContent('経過時間: 30秒')
    expect(mobile.container).toHaveTextContent('経過: 30秒')
    expect(desktop.container).toHaveTextContent('残り約: 30秒')
    expect(mobile.container).toHaveTextContent('ETA 30秒')
  })

  it('[REQ-386/AC-1] displays individual node progress percentage and name with store fallback when managed job lacks node', () => {
    const runningJob = job({ job_id: 'run-1', status: 'running', node: null })
    setManagedState(snapshot([runningJob]), {
      nodeProgress: { percentage: 42, nodeName: 'Fallback KSampler' },
      generationStartTime: Date.now(),
    })
    const { desktop, mobile } = renderBoth(makeState({ isGeneratingHere: true }))
    expect(within(desktop.container).getByText('実行中: Fallback KSampler')).toBeInTheDocument()
    expect(within(desktop.container).getByText('42%')).toBeInTheDocument()
    expect(desktop.container.querySelector('.bg-blue-500')?.getAttribute('style')).toContain('42%')
    expect(within(mobile.container).getByTestId('mobile-progress-line')).toHaveTextContent('Fallback KSampler')
    expect(within(mobile.container).getByText('42%')).toBeInTheDocument()
    expect(within(mobile.container).getByTestId('mobile-running-job-progress-bar').getAttribute('style')).toContain('42%')
  })

  it('[REQ-386/AC-2] immediately renders newly completed auto-follow image in desktop preview without waiting for next batch job', () => {
    const jobs = [
      job({ job_id: 'job-1', status: 'succeeded' }),
      job({ job_id: 'job-2', status: 'running', node: { id: 'k', name: 'Sampler', value: 1, max: 2 } }),
    ]
    setManagedState(snapshot(jobs), { previewImage: null })
    const state = makeState({
      isGeneratingHere: true,
      selectedImg: '/outputs/job-1.png',
      displayImages: ['/outputs/job-1.png', '/outputs/old-history.png'],
    })
    const view = renderGroupedDesktop(<DesktopLayout state={state as never} />)
    const root = view.container.querySelector('[data-testid="generate-parallel-preview"]') as HTMLElement
    expect(root).toBeInTheDocument()
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({})
    } as DOMRect)
    fireEvent(window, new Event('resize'))
    const previewImg = root.querySelector('img')
    expect(previewImg).toBeInTheDocument()
    expect(previewImg?.getAttribute('src')).toBe('/outputs/job-1.png')
  })

  it('[REQ-386/AC-3] displays 100 percent completion and latest image preview upon batch completion', () => {
    const jobs = [
      job({ job_id: 'job-1', status: 'succeeded' }),
      job({ job_id: 'job-2', status: 'succeeded' }),
    ]
    setManagedState(snapshot(jobs), { previewImage: null })
    const state = makeState({
      isGeneratingHere: true,
      selectedImg: '/outputs/job-2.png',
      displayImages: ['/outputs/job-2.png', '/outputs/job-1.png'],
    })
    const { desktop, mobile } = renderBoth(state)
    expect(within(desktop.container).getByText('全体進捗: 2/2 枚目')).toBeInTheDocument()
    expect(within(desktop.container).getAllByText('100%')).toHaveLength(2)
    expect(desktop.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
    expect(desktop.container.querySelector('.bg-blue-500')?.getAttribute('style')).toContain('100%')
    expect(within(mobile.container).getByTestId('mobile-overall-progress-text')).toHaveTextContent('2/2')
    expect(within(mobile.container).getByText('100%')).toBeInTheDocument()
    expect(within(mobile.container).getByTestId('mobile-running-job-progress-bar').getAttribute('style')).toContain('100%')

    const previewRoot = desktop.container.querySelector('[data-testid="generate-parallel-preview"]') as HTMLElement
    expect(previewRoot).toBeInTheDocument()
    vi.spyOn(previewRoot, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({})
    } as DOMRect)
    fireEvent(window, new Event('resize'))
    expect(previewRoot.querySelector('img')?.getAttribute('src')).toBe('/outputs/job-2.png')
  })

  it('[REQ-386/AC-3] keeps 100 percent progress and does not revert to 0 on final event', () => {
    const jobs = [
      job({ job_id: 'job-1', status: 'succeeded' }),
      job({ job_id: 'job-2', status: 'succeeded' }),
    ]
    setManagedState(snapshot(jobs), { previewImage: null })
    const state = makeState({
      isGeneratingHere: true,
      selectedImg: '/outputs/job-2.png',
      displayImages: ['/outputs/job-2.png', '/outputs/job-1.png'],
    })
    const { desktop, mobile } = renderBoth(state)
    expect(desktop.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
    expect(mobile.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')

    // Extraneous empty event after completion preserves 100%
    act(() => {
      setManagedState(snapshot(jobs), { previewImage: null, nodeProgress: null })
    })
    expect(desktop.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
    expect(mobile.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
  })

  it('[REQ-335/AC-1] unconfirmed-only normal group is not shown as waiting or in progress and the queue button shows the unconfirmed count', () => {
    setManagedState(snapshot([job({ job_id: 'unconfirmed-1', status: 'unconfirmed', prompt_id: null })]))
    const { desktop, mobile } = renderBoth(makeState())

    expect(screen.queryByText('準備中...')).toBeNull()
    expect(screen.queryByText('実行中: Studio 待機中 (1)')).toBeNull()
    expect(desktop.container.querySelector('.bg-accent-green')?.getAttribute('style') ?? '').not.toContain('100%')
    const chips = screen.getAllByTestId('unconfirmed-count-chip')
    expect(chips).toHaveLength(2)
    expect(chips[0]).toHaveTextContent('状態未確認 1件')
    expect(chips[1]).toHaveTextContent('状態未確認 1')
    expect(desktop.container.querySelector('#queue-open-btn')).toHaveAttribute('aria-label', 'ジョブキュー一覧・管理を開く（状態未確認 1件）')
    expect(mobile.container.querySelector('#queue-management-btn-mobile')).toHaveAttribute('aria-label', expect.stringContaining('状態未確認 1件'))
  })

  it('[REQ-335/AC-1] completed jobs plus an unconfirmed job still show 完了 with the unconfirmed chip', () => {
    const jobs = [
      job({ job_id: 'job-1', status: 'succeeded' }),
      job({ job_id: 'unconfirmed-1', status: 'unconfirmed', prompt_id: null }),
    ]
    setManagedState(snapshot(jobs), { previewImage: null })
    const { desktop, mobile } = renderBoth(makeState({ isGeneratingHere: true, selectedImg: '/outputs/job-1.png', displayImages: ['/outputs/job-1.png'] }))

    expect(desktop.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
    expect(mobile.container.querySelector('.bg-accent-green')?.getAttribute('style')).toContain('100%')
    expect(screen.getAllByText('完了').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('unconfirmed-count-chip')).toHaveLength(2)
  })
})

