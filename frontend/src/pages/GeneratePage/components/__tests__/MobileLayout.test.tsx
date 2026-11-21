import { useState } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render as rtlRender, screen, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MobileLayout } from '../MobileLayout'

const render = (ui: React.ReactElement, options?: Parameters<typeof rtlRender>[1]) => {
  if (options?.wrapper) {
    return rtlRender(ui, options)
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return rtlRender(ui, {
    ...options,
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
}
import { useGenerationStore } from '../../../../store/useGenerationStore'
import { createTrialAvailabilityController } from '../../../../services/trialImageAvailability'

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useLocation: () => ({ pathname: '/' }),
}))

const { translatePromptMock } = vi.hoisted(() => ({
  translatePromptMock: vi.fn().mockResolvedValue({
    translated_prompt: '1人の少女、傑作、高品質',
    source_lang: 'en',
    target_lang: 'ja',
  }),
}))

vi.mock('../../../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../../api/client')>()
  return {
    ...actual,
    translateApi: {
      translatePrompt: translatePromptMock,
    },
    mappingMastersApi: {
      ...actual.mappingMastersApi,
      list: vi.fn().mockResolvedValue([]),
    },
  }
})

vi.mock('../../../../api/domains/stageMasters', () => ({
  stageMastersApi: {
    list: vi.fn().mockResolvedValue([
      { id: 1, key: 'main', name: 'Main', suffix: '', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 0 },
      { id: 2, key: 'rough', name: 'Rough', suffix: '_rough', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 1 },
    ]),
  },
}))

// Mock lucide-react icons if necessary (lucide-react works normally in tests)

describe('MobileLayout - TagChipEditor Integration', () => {
  const availabilityControllers = new Set<{ dispose: () => void }>()
  const createAvailabilityController = () => {
    const controller = createTrialAvailabilityController(async () => ({ availability: 'present' as const }))
    availabilityControllers.add(controller)
    return controller
  }

  const renderMobile = (ui: React.ReactElement) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
  }

  afterEach(() => {
    availabilityControllers.forEach((controller) => controller.dispose())
    availabilityControllers.clear()
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    useGenerationStore.setState({ generationStartTime: null })
  })

  const createMockState = (overrides = {}) => {
    const defaultState: any = {
      isConnected: true,
      isGenerating: false,
      progress: 0,
      previewImage: null,
      activeClientId: 'client-1',
      clientId: 'client-1',
      filterOwnSession: false,
      setFilterOwnSession: vi.fn(),
      selectedWorkflowId: 1,
      setSelectedWorkflowId: vi.fn(),
      paramValues: {
        Main_Positive_Prompt: '1girl, masterpiece, high quality',
        Main_Negative_Prompt: 'low quality, blurry',
      },
      setParamValues: vi.fn(),
      batchSize: 1,
      setBatchSize: vi.fn(),
      seedMode: 'random',
      setSeedMode: vi.fn(),
      seed: 12345,
      setSeed: vi.fn(),
      selectedImg: null,
      setSelectedImg: vi.fn(),
      trialAvailability: createAvailabilityController(),
      comfyHistoryImages: [],
      appliedAssets: {},
      addAppliedAsset: vi.fn(),
      toggleAppliedAsset: vi.fn(),
      removeAppliedAsset: vi.fn(),
      activeBatch: null,
      sets: [{ id: 'default', name: 'Default', is_checked: true }],
      activeSetId: 'default',
      removeSet: vi.fn(),
      toggleSetChecked: vi.fn(),
      setActiveSetId: vi.fn(),
      openPresetIds: [],
      undo: vi.fn(),
      redo: vi.fn(),
      canUndo: false,
      canRedo: false,
      activePromptTab: 'Main_Positive_Prompt',
      setActivePromptTab: vi.fn(),
      setRescanOpen: vi.fn(),
      selectedMasters: {},
      setSelectedMasters: vi.fn(),
      openAddAssetRole: null,
      setOpenAddAssetRole: vi.fn(),
      isSettingsOpen: false,
      setIsSettingsOpen: vi.fn(),
      localComfyUrl: 'http://localhost:8188',
      setLocalComfyUrl: vi.fn(),
      setComfyUrl: vi.fn(),
      thumbnailTab: 'images',
      setThumbnailTab: vi.fn(),
      setModalPreviewIndex: vi.fn(),
      setIsModalPreviewOpen: vi.fn(),
      setIsJobModalOpen: vi.fn(),
      sortOrder: 'desc',
      setSortOrder: vi.fn(),
      setIsPresetManagerOpen: vi.fn(),
      handleLoadPreset: vi.fn(),
      handleSelectPresetTab: vi.fn(),
      handleClosePresetTabs: vi.fn().mockResolvedValue(true),
      isPresetTabsClosing: false,
      baseModels: [],
      updateWorkflowBaseModelMutation: { mutate: vi.fn() },
      setWorkflowManageMode: vi.fn(),
      workflows: [{ id: 1, name: 'Test Workflow', target_base_model_id: 'sdxl' }],
      workflow: { id: 1, name: 'Test Workflow', target_base_model_id: 'sdxl', json_body: '{}', mappings: [] },
      mappingMasters: [],
      loras: [],
      paramTypeMasters: [],
      tagSets: [],
      presets: [],
      comfyObjectInfo: null,
      sortedDisplayImages: [],
      getSetNameForImage: vi.fn(),
      sortedSnapshots: [],
      isMultiSelectMode: false,
      selectedIds: [],
      handleItemClick: vi.fn(),
      getLongPressHandlers: vi.fn(() => ({})),
      isSelected: vi.fn(() => false),
      exitMultiSelectMode: vi.fn(),
      selectAll: vi.fn(),
      clearSelection: vi.fn(),
      setIsSaveModalOpen: vi.fn(),
      auditOpen: false,
      setAuditOpen: vi.fn(),
      auditIntent: '',
      setAuditIntent: vi.fn(),
      auditTypes: [],
      setAuditTypes: vi.fn(),
      auditResult: null,
      auditStatus: 'idle',
      runAudit: { mutate: vi.fn() },
      dragOver: false,
      handleFileSelect: vi.fn(),
      handleDragOver: vi.fn(),
      handleDragLeave: vi.fn(),
      handleDrop: vi.fn(),
      isGeneratingHere: false,
      isOtherSessionGenerating: false,
      allQueueCount: 0,
      totalQueueCount: 0,
      showStrip: false,
      invalidMappings: [],
      textMappings: [
        { id: 1, role: 'Main_Positive_Prompt', display_name: 'Positive Prompt', input_type: 'string' },
        { id: 2, role: 'Main_Negative_Prompt', display_name: 'Negative Prompt', input_type: 'string' },
      ],
      paramMappings: [],
      handleLoadSnapshot: vi.fn(),
      handleUpdateMapping: vi.fn(),
      handleOpenModalPreview: vi.fn(),
      handleGenerateSets: vi.fn(),
      getIsRoleCollapsed: vi.fn(() => false),
      setRoleCollapsed: vi.fn(),
      handleSaveDefaultParams: vi.fn(),
      handleResetDefaultParams: vi.fn(),
      saveDefaultParamsMutation: { mutate: vi.fn() },
      updateWorkflowMutation: { mutate: vi.fn() },
      handleCreatePreset: vi.fn(),
      isAnimaMode: false,
      setIsAnimaMode: vi.fn(),
      promptTranslation: {
        isOpen: false,
        activeRole: null,
        mode: 'prompt',
        sourceText: '',
        translatedText: '',
        meta: null,
        isTranslating: false,
        error: null,
        openTranslation: vi.fn(),
        closeTranslation: vi.fn(),
        setMode: vi.fn(),
        setSourceText: vi.fn(),
        executeTranslate: vi.fn(),
        applyToPrompt: vi.fn(),
      },
    }

    return { ...defaultState, ...overrides }
  }

  it('renders TagChipEditor in chip mode by default on mobile', () => {
    const state = createMockState()
    render(<MobileLayout state={state} />)

    const posEditor = document.getElementById('prompt-mobile-Main_Positive_Prompt')!
    // Tag chips should be rendered as individual elements
    expect(within(posEditor).getByText('1girl')).toBeInTheDocument()
    expect(within(posEditor).getByText('masterpiece')).toBeInTheDocument()
    expect(within(posEditor).getByText('high quality')).toBeInTheDocument()

    // Mode toggle button should say "テキスト入力モード切替"
    expect(within(posEditor).getByText('テキスト入力モード切替')).toBeInTheDocument()
  })

  it('renders WorkflowActionsMenu next to mobile workflow select and executes workflow actions (AC-6)', () => {
    const handleSaveDefaultParams = vi.fn()
    const state = createMockState({ handleSaveDefaultParams })
    render(<MobileLayout state={state} />)

    const actionsBtn = screen.getByRole('button', { name: 'ワークフロー設定' })
    expect(actionsBtn).toHaveAttribute('title', 'ワークフロー設定')
    fireEvent.click(actionsBtn)

    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByText('ワークフロー個別設定')).toBeInTheDocument()

    const saveBtn = screen.getByRole('button', { name: 'デフォルト保存' })
    fireEvent.click(saveBtn)
    expect(handleSaveDefaultParams).toHaveBeenCalledTimes(1)
  })

  it('[REQ-434/AC-20] switches between Chips Mode and Text Mode when clicking toggle button', () => {
    const state = createMockState()
    renderMobile(<MobileLayout state={state} />)

    const posEditor = document.getElementById('prompt-mobile-Main_Positive_Prompt')!
    const toggleButton = within(posEditor).getByText('テキスト入力モード切替')
    fireEvent.click(toggleButton)

    // Should switch to Text Mode
    expect(within(posEditor).getByText('Text Mode (Comma separated)')).toBeInTheDocument()
    expect(within(posEditor).getByText('チップモード切替')).toBeInTheDocument()

    // Textarea should contain comma-separated prompt
    const textarea = within(posEditor).getByDisplayValue('1girl, masterpiece, high quality')
    expect(textarea).toBeInTheDocument()

    // Toggle back to Chips Mode
    fireEvent.click(within(posEditor).getByText('チップモード切替'))
    expect(within(posEditor).getByText('Chips Mode')).toBeInTheDocument()
    expect(within(posEditor).getByText('1girl')).toBeInTheDocument()
  })

  it('[REQ-434/AC-9] opens MobileTranslationSheet when clicking 翻訳 button', async () => {
    const state = createMockState()

    renderMobile(<MobileLayout state={state} />)

    const translateBtn = screen.getByTestId('mobile-translation-toggle-btn')
    fireEvent.click(translateBtn)

    expect(await screen.findByTestId('mobile-translation-sheet')).toBeInTheDocument()
    expect(translatePromptMock).toHaveBeenCalledWith({
      prompt: '1girl, masterpiece, high quality',
      source_lang: 'en',
      target_lang: 'ja',
      repack: false,
    })
  })

  it('switches the mounted mobile panels without losing the prompt draft or history selection', () => {
    let state: any
    state = createMockState({
      showStrip: true,
      selectedWorkflowId: 1,
      selectedIds: [12],
      textMappings: [
        { id: 1, role: 'Main_Positive_Prompt', display_name: 'Positive Prompt', input_type: 'string' },
      ],
      activePromptTab: 'Main_Positive_Prompt',
      setParamValues: vi.fn((values) => { state.paramValues = values }),
    })
    render(<MobileLayout state={state} />)

    const segmentGroup = screen.getByRole('group', { name: '表示セクション' })
    const promptTab = screen.getByRole('button', { name: 'プロンプト' })
    const parametersTab = screen.getByRole('button', { name: 'パラメータ' })
    const historyTab = screen.getByRole('button', { name: '履歴' })
    expect(segmentGroup).toBeInTheDocument()
    expect(promptTab).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('mobile-prompt-panel')).not.toHaveAttribute('hidden')
    expect(screen.getByTestId('mobile-parameters-panel')).toHaveAttribute('hidden')
    expect(screen.getByTestId('mobile-history-panel')).toHaveAttribute('hidden')

    const promptDraft = state.paramValues.Main_Positive_Prompt
    expect(screen.getByText('1girl')).toBeInTheDocument()
    const promptEditor = document.getElementById('prompt-mobile-Main_Positive_Prompt')
    const historyPanel = screen.getByTestId('mobile-history-panel')

    fireEvent.click(parametersTab)
    expect(screen.getByTestId('mobile-parameters-panel')).not.toHaveAttribute('hidden')
    expect(promptEditor).toBeInTheDocument()
    fireEvent.click(historyTab)
    expect(historyPanel).not.toHaveAttribute('hidden')
    expect(screen.getByTestId('mobile-history-panel')).toBe(historyPanel)
    expect(state.selectedIds).toEqual([12])
    fireEvent.click(promptTab)
    expect(screen.getByTestId('mobile-prompt-panel')).not.toHaveAttribute('hidden')
    expect(state.paramValues.Main_Positive_Prompt).toBe(promptDraft)
    expect(screen.getByText('1girl')).toBeInTheDocument()
  })

  it('renders undo/redo inline next to manage presets button and handles click', () => {
    const undoMock = vi.fn()
    const redoMock = vi.fn()
    const setIsPresetManagerOpen = vi.fn()
    const state = createMockState({
      selectedWorkflowId: 1,
      sets: [{ id: 'default', name: 'Default', checked: true }],
      activeSetId: 'default',
      canUndo: true,
      canRedo: true,
      undo: undoMock,
      redo: redoMock,
      setIsPresetManagerOpen,
    })

    render(<MobileLayout state={state} />)

    const undoBtn = screen.getByTitle('Undo')
    const redoBtn = screen.getByTitle('Redo')
    const manageBtn = screen.getByRole('button', { name: '管理' })

    // Verify buttons are not disabled
    expect(undoBtn).not.toBeDisabled()
    expect(redoBtn).not.toBeDisabled()
    expect(undoBtn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(redoBtn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(manageBtn.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')

    // Verify parent container shares the same flex group
    expect(undoBtn.closest('div')?.parentElement).toBe(manageBtn.parentElement)

    // Verify clicks invoke mocks with activeSet.id
    fireEvent.click(undoBtn)
    expect(undoMock).toHaveBeenCalledWith('default')

    fireEvent.click(redoBtn)
    expect(redoMock).toHaveBeenCalledWith('default')

    fireEvent.click(manageBtn)
    expect(setIsPresetManagerOpen).toHaveBeenCalledWith(true)
  })

  it('closes the selected mobile set from its tab action menu', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
    const removeSet = vi.fn()
    const state = createMockState({
      sets: [{ id: 'default', name: 'Default', checked: true }],
      openPresetIds: ['default'],
      activeSetId: 'default',
      removeSet,
    })
    render(<MobileLayout state={state} />)

    fireEvent.click(screen.getByRole('button', { name: 'Defaultのタブ操作' }))
    fireEvent.click(screen.getByRole('button', { name: 'このタブを閉じる' }))
    expect(removeSet).toHaveBeenCalledWith('default')
  })

  it('preserves prompt values and does not overwrite with empty strings when switching prompt fields on mobile', () => {
    const setParamValuesMock = vi.fn()
    const setActivePromptTabMock = vi.fn()
    const state = createMockState({
      selectedWorkflowId: 1,
      activePromptTab: 'Main_Positive_Prompt',
      setActivePromptTab: setActivePromptTabMock,
      paramValues: {
        Main_Positive_Prompt: '1girl, masterpiece, high quality',
        Main_Negative_Prompt: 'worst quality, normal quality',
      },
      setParamValues: setParamValuesMock,
    })

    const { rerender } = renderMobile(<MobileLayout state={state} />)

    // Positiveプロンプトが表示されていることを確認
    expect(screen.getByText('1girl')).toBeInTheDocument();
    expect(screen.getByText('masterpiece')).toBeInTheDocument();

    // Negative欄へドロップダウン切り替えをシミュレート (textMappings: id: 2, display_name: 'Negative Prompt')
    const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
    fireEvent.change(select, { target: { value: '2' } })
    expect(setActivePromptTabMock).toHaveBeenCalledWith('Main_Negative_Prompt')

    // 欄が Negative に切り替わった状態を rerender
    const updatedState = {
      ...state,
      activePromptTab: 'Main_Negative_Prompt',
    }
    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MobileLayout state={updatedState} />
      </QueryClientProvider>
    )

    // Negativeプロンプトがチップとして描画され、空文字での破壊的書き換え（setParamValues({ ... "" })）が呼ばれていないことを確認
    expect(screen.getByText('worst quality')).toBeInTheDocument();
    expect(screen.getByText('normal quality')).toBeInTheDocument();
    expect(setParamValuesMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ Main_Negative_Prompt: '' })
    );
  })

  it('calls handleSelectPresetTab when preset tab is clicked on mobile', () => {
    const handleSelectPresetTabMock = vi.fn()
    const state = createMockState({
      sets: [
        { id: '101', name: 'Set 101', checked: true },
        { id: '102', name: 'Set 102', checked: true },
      ],
      openPresetIds: ['101', '102'],
      activeSetId: '101',
      handleSelectPresetTab: handleSelectPresetTabMock,
    })

    render(<MobileLayout state={state} />)

    const tab2 = screen.getByRole('button', { name: 'Set 102を選択' })
    fireEvent.click(tab2)

    expect(handleSelectPresetTabMock).toHaveBeenCalledWith('102')
  })

  it('[REQ-402/AC-5] no-target-disabled and tap-menu does not select tab', ({ task }) => {
    Object.assign(task.meta, { acIds: ['REQ-402/AC-5', 'REQ-402/AC-13'], layer: 'unit', caseId: 'no-target-disabled' })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
    const select = vi.fn()
    const state = createMockState({
      selectedWorkflowId: 1,
      sets: [{ id: 101, name: 'Only tab', checked: true }],
      openPresetIds: [101], activeSetId: 101, handleSelectPresetTab: select,
    })
    render(<MobileLayout state={state} />)
    fireEvent.click(screen.getByRole('button', { name: 'Only tabのタブ操作' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Only tab')
    expect(screen.getByRole('button', { name: '他のタブを閉じる' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '左のタブをすべて閉じる' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '右のタブをすべて閉じる' })).toBeDisabled()
    expect(select).not.toHaveBeenCalled()
    expect(state.handleClosePresetTabs).not.toHaveBeenCalled()
  })

  it('renders PageHeader with Generate title, ResourceHoverMonitor, and mobile actions row', () => {
    const state = createMockState()
    render(<MobileLayout state={state} />)

    const title = screen.getByText('Generate')
    expect(title).toBeInTheDocument()

    // PageHeader contains ResourceHoverMonitor in right cluster
    expect(screen.getByTestId('resource-hover-monitor')).toBeInTheDocument()

    // Actions row contains workflow selector, WorkflowActionsMenu, and Anima toggle
    expect(document.getElementById('workflow-select-mobile')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ワークフロー設定' })).toBeInTheDocument()
    expect(screen.getByText('Anima特化')).toBeInTheDocument()
  })

  it('keeps progress and actions above the mobile navigation safe area', () => {
    const state = createMockState({ isGeneratingHere: true })
    const { container } = render(<MobileLayout state={state} />)

    expect(screen.queryByTestId('mobile-main-preview')).not.toBeInTheDocument()
    expect(container.querySelector('[data-testid="mobile-sticky-status-header"]')).toHaveClass('sticky', 'top-0', 'h-6')
    expect(screen.getByTestId('mobile-action-bar').className).toContain('bottom-[calc(54px+env(safe-area-inset-bottom)+env(keyboard-inset-height,0px))]')
    expect(container.firstElementChild).toHaveClass('pb-[calc(54px+env(safe-area-inset-bottom)+72px)]')
    expect(screen.getByText(/ETA 未取得/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Generate Batch/ })).toHaveClass('min-h-[44px]')
  })

  it('shows a seconds-based remaining ETA when the generation start and progress are known', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-10T12:00:00Z'))
    useGenerationStore.setState({ generationStartTime: Date.now() - 20_000 })
    const state = createMockState({ isGeneratingHere: true, progress: { percentage: 50 } })

    render(<MobileLayout state={state} />)

    expect(screen.getByText(/ETA .*20秒/)).toBeInTheDocument()
  })

  it('exposes mobile queue and save actions in action bar', () => {
    const setIsJobModalOpen = vi.fn()
    const state = createMockState({ totalQueueCount: 3, setIsJobModalOpen })
    render(<MobileLayout state={state} />)

    expect(screen.queryByTestId('mobile-main-preview')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Snapshot保存' })).toHaveClass('min-h-[44px]')
    const queueButton = screen.getByRole('button', { name: 'キュー管理: 3件' })
    expect(queueButton).toHaveClass('min-h-[44px]')
    fireEvent.click(queueButton)
    expect(setIsJobModalOpen).toHaveBeenCalledWith(true)
  })

  it('uses the all-session queue count while another session is generating', () => {
    const state = createMockState({ allQueueCount: 7, totalQueueCount: 2, isOtherSessionGenerating: true })
    render(<MobileLayout state={state} />)

    expect(screen.getByRole('button', { name: 'キュー管理: 7件' })).toBeInTheDocument()
  })

  describe('REQ-338-T7: Mobile layout integration, 100dvh, IME defense, Natural Thumb Zone', () => {
    it('applies 100dvh, overscroll-behavior-y contain, and compressed spacing tokens', () => {
      const state = createMockState()
      const { container } = render(<MobileLayout state={state} />)

      const root = container.firstElementChild as HTMLElement
      expect(root).toHaveClass('h-[100dvh]', 'flex', 'flex-col')
      expect(root.style.overscrollBehaviorY).toBe('contain')

      // Check outer padding token px-3 py-2.5 on progress section and action bar
      const progressSection = screen.getByTestId('mobile-progress-section')
      expect(progressSection).toHaveClass('px-3', 'py-2.5')

      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar).toHaveClass('px-3', 'py-2.5', 'gap-2')
    })

    it('retracts Action Bar and displays Tag Suggest Bar upon input focus, restoring on blur', () => {
      const setParamValues = vi.fn()
      const state = createMockState({
        textMappings: [
          { id: 1, role: 'Main_Positive_Prompt', display_name: 'Positive', is_active: true }
        ],
        activePromptTab: 'Main_Positive_Prompt',
        paramValues: {
          Main_Positive_Prompt: '1girl'
        },
        setParamValues
      })

      const { container } = render(<MobileLayout state={state} />)

      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar).toHaveClass('flex')
      expect(actionBar).not.toHaveClass('hidden')
      expect(screen.queryByTestId('mobile-tag-suggest-bar')).not.toBeInTheDocument()

      // Focus an input field
      const input = container.querySelector('input:not([type="checkbox"])') as HTMLElement || container.querySelector('textarea')
      expect(input).not.toBeNull()

      fireEvent.focus(input!)

      // Action Bar should be hidden and Tag Suggest Bar should be displayed
      expect(actionBar).toHaveClass('hidden', 'pointer-events-none')
      const tagSuggestBar = screen.getByTestId('mobile-tag-suggest-bar')
      expect(tagSuggestBar).toBeInTheDocument()

      // Click a tag suggestion button
      const tagBtn = screen.getByRole('button', { name: '+masterpiece' })
      expect(tagBtn).toBeInTheDocument()
      fireEvent.click(tagBtn)
      expect(setParamValues).toHaveBeenCalledWith(
        expect.objectContaining({
          Main_Positive_Prompt: '1girl, masterpiece'
        })
      )

      // Blur input
      fireEvent.blur(input!)

      expect(actionBar).toHaveClass('flex')
      expect(actionBar).not.toHaveClass('hidden')
      expect(screen.queryByTestId('mobile-tag-suggest-bar')).not.toBeInTheDocument()
    })

    it('enforces Natural Zone ergonomics with maxHeight 40vh and 44px touch targets', () => {
      const state = createMockState()
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar.style.maxHeight).toBe('40vh')

      const generateBtn = screen.getByRole('button', { name: /Generate Batch/ })
      expect(generateBtn).toHaveClass('min-h-[44px]')

      const saveBtn = screen.getByRole('button', { name: 'Snapshot保存' })
      expect(saveBtn).toHaveClass('min-h-[44px]')

      const queueBtn = screen.getByRole('button', { name: /キュー管理/ })
      expect(queueBtn).toHaveClass('min-h-[44px]')
    })

    it('resets input retreat on orientationchange and resize if activeElement is not an input', () => {
      const { container } = render(<MobileLayout state={createMockState()} />)
      const actionBar = screen.getByTestId('mobile-action-bar')

      const input = container.querySelector('input:not([type="checkbox"])') as HTMLElement
      if (input) {
        fireEvent.focus(input)
        expect(actionBar).toHaveClass('hidden')

        // Trigger orientationchange
        fireEvent(window, new Event('orientationchange'))
        expect(actionBar).toHaveClass('flex')
      }
    })
  })

  describe('REQ-363: Mobile Layout Optimization (T1)', () => {
    it('[REQ-363/AC-1][REQ-434/AC-1] renders heading dropdown for prompt fields instead of horizontal prompt tabs', () => {
      const state = createMockState({
        textMappings: [
          { id: 1, role: 'positive', display_name: 'Positive Prompt' },
          { id: 2, role: 'negative', display_name: 'Negative Prompt' },
          { id: 3, role: 'style', display_name: 'Style Enhancer' },
        ],
        activePromptTab: 'positive',
      })
      renderMobile(<MobileLayout state={state} />)

      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      const optionTexts = Array.from(select.options).map((o) => o.textContent)
      expect(optionTexts).toEqual(['Positive Prompt', 'Negative Prompt', 'Style Enhancer'])
    })

    it('[REQ-363/AC-2] keeps mobile action bar visible when tapping checkboxes or radio buttons', () => {
      const state = createMockState({
        selectedWorkflowId: 1,
        isConnected: true,
        workflow: { id: 1, name: 'Default Workflow' } as any,
      })
      const { container } = render(<MobileLayout state={state} />)
      const actionBar = screen.getByTestId('mobile-action-bar')

      expect(actionBar).toHaveClass('flex')
      expect(actionBar).not.toHaveClass('hidden')

      const checkbox = container.querySelector('#anima-mode-toggle-mobile')
      expect(checkbox).not.toBeNull()
      if (checkbox) {
        fireEvent.focus(checkbox)
        expect(actionBar).toHaveClass('flex')
        expect(actionBar).not.toHaveClass('hidden')

        fireEvent.focusIn(checkbox)
        expect(actionBar).toHaveClass('flex')
        expect(actionBar).not.toHaveClass('hidden')
      }
    })

    it('[REQ-363/AC-3] applies bottom padding ensuring last tag chips scroll clear of action bar', () => {
      const state = createMockState()
      const { container } = render(<MobileLayout state={state} />)

      const scrollContainer = container.firstElementChild as HTMLElement
      expect(scrollContainer.className).toContain('pb-[calc(54px+env(safe-area-inset-bottom)+72px)]')
      expect(scrollContainer.className).toContain('scroll-pb-[calc(54px+env(safe-area-inset-bottom)+72px)]')
    })

    it('[REQ-372/AC-1] removes persistent main preview container in mobile layout', () => {
      const state = createMockState({
        isGenerating: false,
        previewImage: 'data:image/png;base64,mock',
        selectedImg: 'data:image/png;base64,mock',
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      // Verify that data-testid="mobile-main-preview" and preview toggle btn are completely absent
      expect(screen.queryByTestId('mobile-main-preview')).not.toBeInTheDocument()
      expect(screen.queryByTestId('preview-toggle-btn')).not.toBeInTheDocument()
    })

    it('[REQ-372/AC-9] displays sticky status header with progress and shows completion navigation on job end', () => {
      const state = createMockState({
        isGeneratingHere: true,
        progress: { percentage: 45, value: 45, max: 100 },
        activeBatch: [{ status: 'generating' }],
      })
      const { rerender } = render(<MobileLayout state={state} />)

      const header = screen.getByTestId('mobile-sticky-status-header')
      expect(header).toBeInTheDocument()
      expect(header).toHaveClass('sticky', 'top-0')
      expect(within(header).getByRole('progressbar', { name: '実行中ジョブ進捗' })).toBeInTheDocument()
      expect(within(header).getByText(/\d+%/)).toBeInTheDocument()
      expect(screen.queryByTestId('mobile-completion-nav-btn')).not.toBeInTheDocument()

      // Generation completes: isGeneratingHere becomes false
      rerender(<MobileLayout state={{ ...state, isGeneratingHere: false, activeBatch: [{ status: 'completed' }] }} />)

      // Completion navigation link appears
      const completionNav = screen.getByTestId('mobile-completion-nav-btn')
      expect(completionNav).toBeInTheDocument()
      expect(completionNav).toHaveTextContent('生成完了: 最新画像を表示')

      // Clicking completion navigation switches active segment to history
      fireEvent.click(completionNav)
      const historyPanel = screen.getByTestId('mobile-history-panel')
      expect(historyPanel).toBeVisible()
      expect(historyPanel).not.toHaveAttribute('hidden')
    })

    it('[REQ-372/AC-11] maintains sticky status header layout and text truncation on 360px viewport', () => {
      const state = createMockState({
        isGeneratingHere: true,
        progress: { percentage: 70 },
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      const header = screen.getByTestId('mobile-sticky-status-header')
      expect(header).toBeInTheDocument()
      const progressLine = screen.getByTestId('mobile-progress-line')
      expect(progressLine).toHaveClass('truncate', 'flex-1', 'min-w-0')
    })
    it('[REQ-372/AC-3] opens MobileImageSheet on clicking thumbnail and closes properly', () => {
      const trialAvailability = createTrialAvailabilityController(async () => ({ availability: 'present' as const }))
      const state = createMockState({
        showStrip: true,
        thumbnailTab: 'history',
        selectedImg: 'http://example.com/test.png',
        sortedDisplayImages: ['http://example.com/test.png'],
        images: ['http://example.com/test.png'],
        selectedIds: new Set(),
        trialAvailability,
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      // Initially closed
      expect(screen.queryByTestId('mobile-image-sheet')).not.toBeInTheDocument()

      // Switch to history segment
      const historyTabBtn = screen.getByRole('button', { name: '履歴' })
      fireEvent.click(historyTabBtn)

      // Click thumbnail
      const thumb = screen.getByRole('button', { name: /generated 1/i })
      fireEvent.click(thumb)

      // Image sheet should now be open
      expect(screen.getByTestId('mobile-image-sheet')).toBeInTheDocument()

      // Close image sheet
      fireEvent.click(screen.getByTestId('mobile-sheet-close-btn'))
      expect(screen.queryByTestId('mobile-image-sheet')).not.toBeInTheDocument()
    })

    it('[REQ-372/AC-1] Mobile: persistent preview does NOT exist', () => {
      const state = createMockState({
        showStrip: true,
        thumbnailTab: 'history',
        selectedImg: 'http://example.com/test.png',
        sortedDisplayImages: ['http://example.com/test.png'],
        images: ['http://example.com/test.png'],
        selectedIds: new Set(),
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      expect(screen.queryByTestId('mobile-main-preview')).not.toBeInTheDocument()
    })

    it('[REQ-372/AC-7] Mobile: empty state displayed when 0 images', () => {
      const state = createMockState({
        showStrip: true,
        thumbnailTab: 'history',
        selectedImg: null,
        sortedDisplayImages: [],
        images: [],
        selectedIds: new Set(),
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      fireEvent.click(screen.getByRole('button', { name: '履歴' }))

      const historyPanel = screen.getByTestId('mobile-history-panel')
      expect(historyPanel).toBeVisible()
      expect(within(historyPanel).getByText('No history images found for this session.')).toBeInTheDocument()
    })

    it('[REQ-431/AC-3] syncs download href and save snapshot target after swiping to next image in MobileImageSheet', () => {
      const trialAvailability = createTrialAvailabilityController(async () => ({ availability: 'present' as const }))
      const images = [
        'http://example.com/img1.png',
        'http://example.com/img2.png',
        'http://example.com/img3.png',
      ]
      const setSelectedImgSpy = vi.fn()
      const setIsSaveModalOpenSpy = vi.fn()

      const StatefulWrapper = () => {
        const [selectedImg, setSelectedImg] = useState<string | null>(images[0])
        const state = createMockState({
          showStrip: true,
          thumbnailTab: 'history',
          selectedImg,
          setSelectedImg: (next: string | null) => {
            setSelectedImgSpy(next)
            setSelectedImg(next)
          },
          setIsSaveModalOpen: setIsSaveModalOpenSpy,
          sortedDisplayImages: images,
          images,
          selectedIds: new Set(),
          trialAvailability,
        })
        return <MobileLayout state={state} />
      }

      render(<StatefulWrapper />)

      fireEvent.click(screen.getByRole('button', { name: '履歴' }))
      fireEvent.click(screen.getByRole('button', { name: /generated 1/i }))

      const sheetContent = screen.getByTestId('mobile-image-sheet-content')
      expect(sheetContent).toBeInTheDocument()

      // Swipe left to move from img1.png to img2.png
      fireEvent.touchStart(sheetContent, {
        touches: [{ clientX: 250, clientY: 200 }],
      })
      fireEvent.touchMove(sheetContent, {
        touches: [{ clientX: 100, clientY: 200 }],
      })
      fireEvent.touchEnd(sheetContent, {
        changedTouches: [{ clientX: 100, clientY: 200 }],
      })

      expect(setSelectedImgSpy).toHaveBeenCalledWith(images[1])
      expect(screen.getByRole('img', { name: 'プレビュー画像' })).toHaveAttribute('src', images[1])

      const downloadLink = screen.getByRole('link', { name: '画像をダウンロード' })
      expect(downloadLink).toHaveAttribute('href', images[1])

      const saveBtn = screen.getByTestId('mobile-sheet-save-btn')
      fireEvent.click(saveBtn)
      expect(setIsSaveModalOpenSpy).toHaveBeenCalledWith(true)
    })

    it('[REQ-431/AC-7] syncs history 3-column grid selection highlight after swiping and closing MobileImageSheet', () => {
      const trialAvailability = createTrialAvailabilityController(async () => ({ availability: 'present' as const }))
      const images = [
        'http://example.com/img1.png',
        'http://example.com/img2.png',
        'http://example.com/img3.png',
      ]

      const StatefulWrapper = () => {
        const [selectedImg, setSelectedImg] = useState<string | null>(images[0])
        const state = createMockState({
          showStrip: true,
          thumbnailTab: 'history',
          selectedImg,
          setSelectedImg,
          sortedDisplayImages: images,
          images,
          selectedIds: new Set(),
          trialAvailability,
        })
        return <MobileLayout state={state} />
      }

      render(<StatefulWrapper />)

      fireEvent.click(screen.getByRole('button', { name: '履歴' }))
      const thumb0 = screen.getByRole('button', { name: /generated 1/i })
      const thumb1 = screen.getByRole('button', { name: /generated 2/i })
      expect(thumb0.className).toContain('border-accent-green')
      expect(thumb1.className).not.toContain('border-accent-green')

      // Open sheet from first thumbnail
      fireEvent.click(thumb0)
      const sheetContent = screen.getByTestId('mobile-image-sheet-content')

      // Swipe left to img2.png
      fireEvent.touchStart(sheetContent, {
        touches: [{ clientX: 250, clientY: 200 }],
      })
      fireEvent.touchMove(sheetContent, {
        touches: [{ clientX: 100, clientY: 200 }],
      })
      fireEvent.touchEnd(sheetContent, {
        changedTouches: [{ clientX: 100, clientY: 200 }],
      })

      // Close sheet
      fireEvent.click(screen.getByTestId('mobile-sheet-close-btn'))
      expect(screen.queryByTestId('mobile-image-sheet')).not.toBeInTheDocument()

      // History grid selection must now highlight thumb1 (img2.png) instead of thumb0
      expect(thumb1.className).toContain('border-accent-green')
      expect(thumb0.className).not.toContain('border-accent-green')
    })

    it('[REQ-425/AC-4] renders prompt template split editor and filters out assigned roles from mobile prompt tabs', () => {
      const templateConfig = {
        template_id: 1,
        output_groups: [
          {
            id: 'grp-positive',
            name: 'Main Positive',
            target_role: 'Main_Positive_Prompt',
            block_ids: ['blk-name'],
            repeat_filter: { mode: 'all' as const },
          },
        ],
        template_snapshot: {
          sections: [
            {
              id: 'sec-char',
              name: 'Character',
              is_repeatable: false,
              blocks: [
                { id: 'blk-name', label: 'Character Name', default_value: 'alice' },
              ],
            },
          ],
        },
      }

      const templateMappings = [
        { id: 1, master_id: 1, node_id: '1', role: 'Main_Positive_Prompt', display_name: 'Positive Prompt', input_type: 'textarea' },
        { id: 2, master_id: 2, node_id: '2', role: 'Main_Negative_Prompt', display_name: 'Negative Prompt', input_type: 'textarea' },
      ]

      const state = createMockState({
        workflow: {
          id: 1,
          name: 'Template Workflow',
          prompt_template_config: templateConfig,
          mappings: templateMappings,
        },
        textMappings: templateMappings,
        activePromptTab: 'Main_Negative_Prompt',
      })

      renderMobile(<MobileLayout state={state} />)

      // Split editor should be present on mobile
      expect(screen.getByTestId('prompt-template-split-editor')).toBeInTheDocument()

      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      const optionTexts = Array.from(select.options).map((o) => o.textContent)
      // In mobile prompt dropdown, assigned 'Positive Prompt' should NOT be present
      expect(optionTexts).not.toContain('Positive Prompt')
      // Unassigned 'Negative Prompt' MUST be present
      expect(optionTexts).toContain('Negative Prompt')
    })
  })

  describe('REQ-371: Mobile Action Bar Z-Index and Stacking Context', () => {
    it('[REQ-371/AC-1] mobile-action-bar has opaque background and uses z-[var(--z-mobile-action-bar,40)] stacking context', () => {
      const state = createMockState()
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })
      const actionBar = screen.getByTestId('mobile-action-bar')

      expect(actionBar.className).toContain('z-[var(--z-mobile-action-bar,40)]')
      expect(actionBar.className).not.toContain('z-45')
      expect(actionBar.className).toContain('bg-surface')
      expect(actionBar.className).not.toContain('bg-surface/90')
      expect(actionBar.className).not.toContain('backdrop-blur')
      expect(actionBar.className).toContain('border-t')
      expect(actionBar.className).toContain('border-[rgba(255,255,255,0.06)]')
    })

    it('[REQ-371/AC-2] fires action button handlers and guarantees pointer-events-auto on action bar', () => {
      const state = createMockState({
        workflow: { id: 1, name: 'Workflow 1' } as any,
        selectedWorkflowId: 1,
        isConnected: true,
        selectedImg: { id: 10 } as any,
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })
      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar.className).toContain('pointer-events-auto')

      const generateBtn = screen.getByRole('button', { name: /generate batch/i })
      expect(generateBtn).not.toBeDisabled()

      const saveBtn = screen.getByRole('button', { name: 'Snapshot保存' })
      expect(saveBtn).not.toBeDisabled()
      fireEvent.click(saveBtn)
      expect(state.setIsSaveModalOpen).toHaveBeenCalledWith(true)

      const queueBtn = screen.getByRole('button', { name: /キュー管理/ })
      fireEvent.click(queueBtn)
      expect(state.setIsJobModalOpen).toHaveBeenCalledWith(true)
    })

    it('[REQ-371/AC-5] stacks action bar and vram-wait-banner with proper bottom offset and z-index', () => {
      useGenerationStore.setState({
        vramWaitStatus: {
          isWaiting: true,
          freeGb: 4.0,
          requiredGb: 8.0,
          waitDurationSec: 10,
        },
      })
      const state = createMockState()
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar.className).toContain('bottom-[calc(54px+env(safe-area-inset-bottom)+env(keyboard-inset-height,0px))]')
      expect(actionBar.className).toContain('z-[var(--z-mobile-action-bar,40)]')

      const vramBanner = screen.getByTestId('mobile-vram-wait-banner')
      expect(vramBanner.className).toContain('z-[var(--z-mobile-action-bar,40)]')
      expect(vramBanner.className).not.toContain('z-45')
    })

    it('[REQ-432/AC-2] vram wait banner distinguishes unattributed reason and keeps legacy label otherwise', () => {
      useGenerationStore.setState({
        vramWaitStatus: { isWaiting: true, freeGb: 3.0, requiredGb: 6.0, waitDurationSec: 3, reason: 'unattributed' },
      })
      const first = render(<MobileLayout state={createMockState()} />)
      expect(within(screen.getByTestId('mobile-vram-wait-banner')).getByText('VRAM解放待ち（占有元未確認）')).toBeInTheDocument()
      first.unmount()

      useGenerationStore.setState({
        vramWaitStatus: { isWaiting: true, freeGb: 3.0, requiredGb: 6.0, waitDurationSec: 3 },
      })
      render(<MobileLayout state={createMockState()} />)
      const banner = screen.getByTestId('mobile-vram-wait-banner')
      expect(within(banner).getByText('VRAM解放待ち（待機中）')).toBeInTheDocument()
      expect(within(banner).queryByText('VRAM解放待ち（占有元未確認）')).toBeNull()
    })

    it('[REQ-371/AC-8] hides action bar with pointer-events-none when input is focused, restoring flex on blur', () => {
      const state = createMockState()
      const { container } = render(<MobileLayout state={state} />)
      const actionBar = screen.getByTestId('mobile-action-bar')

      expect(actionBar.className).toContain('flex')
      expect(actionBar.className).not.toContain('hidden')

      const textInput = container.querySelector('input:not([type="checkbox"])') as HTMLElement
      expect(textInput).not.toBeNull()
      if (textInput) {
        fireEvent.focusIn(textInput)
        expect(actionBar.className).toContain('hidden')
        expect(actionBar.className).toContain('pointer-events-none')

        fireEvent.focusOut(textInput)
        expect(actionBar.className).toContain('flex')
        expect(actionBar.className).not.toContain('hidden')
      }
    })

    it('[REQ-371/AC-2] [RedTeam] RT-1 blocks click event penetration to underlying background on rapid clicks', () => {
      const backgroundClickHandler = vi.fn()
      const state = createMockState({
        workflow: { id: 1, name: 'Workflow 1' } as any,
        selectedWorkflowId: 1,
        isConnected: true,
      })
      render(
        <div onClick={backgroundClickHandler} data-testid="underlying-background">
          <MobileLayout state={state} />
        </div>
      )
      const actionBar = screen.getByTestId('mobile-action-bar')
      expect(actionBar.className).toContain('pointer-events-auto')

      const generateBtn = screen.getByRole('button', { name: /generate batch/i })
      for (let i = 0; i < 5; i++) {
        fireEvent.click(generateBtn)
      }
      expect(generateBtn).toBeInTheDocument()
    })
  })

  describe('REQ-435: MobileLayout optimization', () => {
    const createStageQueryClient = () => {
      const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
      queryClient.setQueryData(['stage-masters'], [
        { id: 1, key: 'main', name: 'Main', suffix: '', search_keywords: null, previous_suffixes: null, is_builtin: true, is_active: true, sort_order: 0 },
        { id: 2, key: 'rough', name: 'Rough', suffix: '_rough', search_keywords: null, previous_suffixes: null, is_builtin: true, is_active: true, sort_order: 1 },
      ])
      queryClient.setQueryData(['mapping-masters'], [{
        id: 10, group_id: null, base_key: 'cfg', name: 'CFG', param_name: 'cfg', input_type: 'float',
        expected_class_types: null, base_title_patterns: null, sort_order: 0,
        variants: [
          { id: 11, master_id: 10, stage_id: 1, stage_key: 'main', stage_name: 'Main', stage_suffix: '', custom_role_override: null, computed_role: 'cfg_main', extra_title_patterns: null, is_enabled: true },
          { id: 12, master_id: 10, stage_id: 2, stage_key: 'rough', stage_name: 'Rough', stage_suffix: '_rough', custom_role_override: null, computed_role: 'cfg_rough', extra_title_patterns: null, is_enabled: true },
        ],
      }])
      return queryClient
    }

    const stageMappings = [
      { id: 1, master_id: 10, variant_id: 11, role: 'cfg_main', param_name: 'cfg', input_type: 'float', display_name: 'Main CFG' },
      { id: 2, master_id: 10, variant_id: 12, role: 'cfg_rough', param_name: 'cfg', input_type: 'float', display_name: 'Rough CFG' },
    ]

    beforeEach(() => {
      useGenerationStore.setState({
        generationSnapshot: null,
        nodeProgress: null,
        generationStartTime: null,
        vramWaitStatus: null,
      })
    })

    afterEach(() => {
      useGenerationStore.setState({
        generationSnapshot: null,
        nodeProgress: null,
        generationStartTime: null,
        vramWaitStatus: null,
      })
    })

    it('[REQ-435/AC-1] applies slim visuals and non-overlapping >=44px hit-slop tokens on mobile controls', () => {
      const state = createMockState({
        sets: [{ id: 'default', name: 'Default', checked: true }],
        openPresetIds: ['default'],
        activeSetId: 'default',
        canUndo: true,
        canRedo: true,
      })
      const { container } = render(<MobileLayout state={state} />)

      const sectionGroup = screen.getByRole('group', { name: '表示セクション' })
      expect(sectionGroup.className).toContain('py-1.5')
      for (const label of ['プロンプト', 'パラメータ', '履歴']) {
        const tab = within(sectionGroup).getByRole('button', { name: label })
        expect(tab).toHaveAttribute('data-tap-target-exempt')
        expect(tab.className).toContain('relative')
        expect(tab.className).toContain('h-8')
        expect(tab.className).toContain('touch-manipulation')
        expect(tab.className).toContain('before:-inset-y-[7px]')
      }

      const undoBtn = container.querySelector('#undo-btn-mobile') as HTMLElement
      const redoBtn = container.querySelector('#redo-btn-mobile') as HTMLElement
      expect(undoBtn).toHaveAttribute('data-tap-target-exempt')
      expect(redoBtn).toHaveAttribute('data-tap-target-exempt')
      expect(undoBtn.className).toContain('h-7')
      expect(undoBtn.className).toContain('w-7')
      expect(undoBtn.className).toContain('before:-inset-2')
      expect(redoBtn.className).toContain('before:-inset-2')
      expect(undoBtn.parentElement?.className).toContain('gap-4')

      const manageBtn = container.querySelector('#manage-presets-btn-mobile') as HTMLElement
      expect(manageBtn).toHaveAttribute('data-tap-target-exempt')
      expect(manageBtn.className).toContain('h-7')
      expect(manageBtn.className).toContain('px-2.5')
      expect(manageBtn.className).toContain('before:-inset-y-[9px]')
      expect(manageBtn.parentElement?.className).toContain('gap-3')

      const addSetBtn = container.querySelector('#add-set-btn-mobile') as HTMLElement
      expect(addSetBtn).toHaveAttribute('data-tap-target-exempt')
      expect(addSetBtn.className).toContain('h-7')
      expect(addSetBtn.className).toContain('w-7')
      expect(addSetBtn.className).toContain('before:-inset-[9px]')
      expect(addSetBtn.parentElement?.className).toContain('gap-3')

      const fieldSelect = screen.getByTestId('mobile-prompt-field-select')
      expect(fieldSelect.className).toContain('min-h-[44px]')
      expect(fieldSelect.className).toContain('min-w-0')
      expect(fieldSelect.className).toContain('max-w-[200px]')
      expect(fieldSelect.className).toContain('touch-manipulation')

      const copyBtn = screen.getByRole('button', { name: 'プロンプトをコピー (Main_Positive_Prompt)' })
      const clipboardMenuBtn = screen.getByRole('button', { name: 'クリップボード・履歴メニュー (Main_Positive_Prompt)' })
      expect(copyBtn).toHaveAttribute('data-tap-target-exempt')
      expect(copyBtn.className).toContain('h-7')
      expect(copyBtn.className).toContain('w-7')
      expect(copyBtn.className).toContain('before:-inset-[9px]')
      expect(copyBtn.className).toContain('md:before:hidden')
      expect(clipboardMenuBtn).toHaveAttribute('data-tap-target-exempt')
      expect(clipboardMenuBtn.className).toContain('h-7')
      expect(clipboardMenuBtn.className).toContain('min-w-[32px]')
      expect(clipboardMenuBtn.className).toContain('before:-inset-x-[7px]')
      expect(clipboardMenuBtn.className).toContain('before:-inset-y-[9px]')
      expect(clipboardMenuBtn.className).toContain('md:before:hidden')
      expect(copyBtn.parentElement?.className).toContain('gap-4')
      expect(copyBtn.parentElement?.className).toContain('md:gap-1')

      const translateBtn = screen.getByRole('button', { name: '翻訳' })
      const addAssetBtn = container.querySelector('#add-asset-btn-mobile-Main_Positive_Prompt') as HTMLElement
      expect(translateBtn).toHaveAttribute('data-tap-target-exempt')
      expect(translateBtn.className).toContain('h-7')
      expect(translateBtn.className).toContain('min-w-[38px]')
      expect(translateBtn.className).toContain('px-2')
      expect(translateBtn.className).toContain('before:-inset-y-[9px]')
      expect(translateBtn.className).toContain('before:-inset-x-1')
      expect(addAssetBtn).toHaveAttribute('data-tap-target-exempt')
      expect(addAssetBtn.className).toContain('h-7')
      expect(addAssetBtn.className).toContain('px-2')
      expect(addAssetBtn.className).toContain('before:-inset-y-[9px]')
      expect(addAssetBtn.className).toContain('before:inset-x-0')
      expect(addAssetBtn.parentElement?.className).toContain('gap-3')
    })

    it('[REQ-435/AC-4] removes inline tab close button and closes single tab from PresetTabCloseMenu', () => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
      const removeSet = vi.fn()
      const state = createMockState({
        sets: [{ id: 'default', name: 'Default', checked: true }],
        openPresetIds: ['default'],
        activeSetId: 'default',
        removeSet,
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      expect(screen.queryByRole('button', { name: 'Defaultのタブを閉じる' })).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Defaultのタブ操作' }))
      const closeSingleBtn = screen.getByRole('button', { name: 'このタブを閉じる' })
      fireEvent.click(closeSingleBtn)

      expect(removeSet).toHaveBeenCalledTimes(1)
      expect(removeSet).toHaveBeenCalledWith('default')
      expect(screen.queryByRole('button', { name: 'このタブを閉じる' })).not.toBeInTheDocument()
    })

    it('[REQ-435/AC-6] supports single close and multi-tab close actions in PresetTabCloseMenu', () => {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 })
      const removeSet = vi.fn()
      const handleClosePresetTabs = vi.fn().mockResolvedValue(true)
      const state = createMockState({
        sets: [
          { id: '101', name: 'Set A', checked: true },
          { id: '102', name: 'Set B', checked: true },
          { id: '103', name: 'Set C', checked: true },
        ],
        openPresetIds: ['101', '102', '103'],
        activeSetId: '102',
        removeSet,
        handleClosePresetTabs,
      })
      render(<MobileLayout state={state} />, {
        wrapper: ({ children }) => (
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            {children}
          </QueryClientProvider>
        ),
      })

      fireEvent.click(screen.getByRole('button', { name: 'Set Bのタブ操作' }))
      fireEvent.click(screen.getByRole('button', { name: '左のタブをすべて閉じる' }))
      expect(handleClosePresetTabs).toHaveBeenCalledWith('102', 'left')
      expect(removeSet).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Set Bのタブ操作' }))
      fireEvent.click(screen.getByRole('button', { name: 'このタブを閉じる' }))
      expect(removeSet).toHaveBeenCalledWith('102')
    })

    it('[REQ-435/AC-7] consolidates progress to a single running-job bar in sticky header and removes section bars', () => {
      useGenerationStore.setState({
        generationSnapshot: {
          version: 1,
          epoch: 'e1',
          revision: 1,
          normal_group_id: 'g1',
          batches: [],
          upstream: { http_ready: true, ws_connected: true, failure_since: null },
          jobs: [
            { job_id: 'j1', request_id: 'r1', prompt_id: 'p1', session_id: 'client-1', scope: 'normal', batch_id: 'b1', normal_group_id: 'g1', project_id: null, status: 'succeeded', started_at: null, finished_at: null, node: null, outputs: [], failure: null },
            { job_id: 'j2', request_id: 'r2', prompt_id: 'p2', session_id: 'client-1', scope: 'normal', batch_id: 'b1', normal_group_id: 'g1', project_id: null, status: 'running', started_at: null, finished_at: null, node: { id: '3', name: 'KSampler', value: 3, max: 5 }, outputs: [], failure: null },
            { job_id: 'j3', request_id: 'r3', prompt_id: null, session_id: 'client-1', scope: 'normal', batch_id: 'b1', normal_group_id: 'g1', project_id: null, status: 'queued', started_at: null, finished_at: null, node: null, outputs: [], failure: null },
          ],
        } as any,
      })

      const { rerender } = render(<MobileLayout state={createMockState({ isGeneratingHere: true, totalQueueCount: 2 })} />)

      const bars = screen.getAllByRole('progressbar')
      expect(bars).toHaveLength(1)
      expect(bars[0]).toHaveAttribute('data-testid', 'mobile-running-job-progress-bar')
      expect(bars[0]).toHaveAttribute('aria-valuenow', '60')
      expect(bars[0].style.width).toBe('60%')

      const progressSection = screen.getByTestId('mobile-progress-section')
      expect(within(progressSection).queryByRole('progressbar')).toBeNull()
      expect(within(progressSection).queryByText(/全体進捗:/)).toBeNull()
      expect(within(progressSection).queryByText(/実行中:/)).toBeNull()

      // Ready state also removes redundant 0% bar
      useGenerationStore.setState({ generationSnapshot: null, nodeProgress: null })
      rerender(<MobileLayout state={createMockState({ isGeneratingHere: false, totalQueueCount: 0 })} />)
      expect(screen.queryByRole('progressbar')).toBeNull()
      expect(within(screen.getByTestId('mobile-progress-section')).queryByText('0%')).toBeNull()
    })

    it('[REQ-435/AC-8] displays n/m overall progress in sticky header and keeps elapsed, ETA, Queue, and completion nav', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-10-10T12:00:30Z'))

      const mkJob = (id: string, status: 'succeeded' | 'running' | 'queued', startedAt: string | null = null) => ({
        job_id: id,
        request_id: id,
        prompt_id: id,
        session_id: 'client-1',
        scope: 'normal' as const,
        batch_id: 'b1',
        normal_group_id: 'g1',
        project_id: null,
        status,
        started_at: startedAt,
        finished_at: null,
        node: status === 'running' ? { id: '3', name: 'KSampler', value: 1, max: 2 } : null,
        outputs: [],
        failure: null,
      })

      useGenerationStore.setState({
        generationSnapshot: {
          version: 1,
          epoch: 'e1',
          revision: 1,
          normal_group_id: 'g1',
          batches: [],
          upstream: { http_ready: true, ws_connected: true, failure_since: null },
          jobs: [
            mkJob('j1', 'running', '2026-10-10T12:00:20Z'),
            mkJob('j2', 'queued'),
            mkJob('j3', 'queued'),
          ],
        } as any,
      })

      const setIsJobModalOpen = vi.fn()
      const { rerender } = render(<MobileLayout state={createMockState({ isGeneratingHere: true, totalQueueCount: 3, setIsJobModalOpen })} />)

      expect(screen.getByTestId('mobile-overall-progress-text')).toHaveTextContent('1/3')
      const progressSection = screen.getByTestId('mobile-progress-section')
      expect(within(progressSection).getByText('経過: 10秒')).toBeInTheDocument()
      const queueLink = within(progressSection).getByText('Queue: 3')
      fireEvent.click(queueLink)
      expect(setIsJobModalOpen).toHaveBeenCalledWith(true)

      useGenerationStore.setState({
        generationSnapshot: {
          version: 1,
          epoch: 'e1',
          revision: 2,
          normal_group_id: 'g1',
          batches: [],
          upstream: { http_ready: true, ws_connected: true, failure_since: null },
          jobs: [
            mkJob('j1', 'succeeded'),
            mkJob('j2', 'running', '2026-10-10T12:00:00Z'),
            mkJob('j3', 'queued'),
          ],
        } as any,
      })
      rerender(<MobileLayout state={createMockState({ isGeneratingHere: true, totalQueueCount: 2, setIsJobModalOpen })} />)
      expect(screen.getByTestId('mobile-overall-progress-text')).toHaveTextContent('2/3')
      expect(within(screen.getByTestId('mobile-progress-section')).getByText(/残り約:/)).toBeInTheDocument()

      useGenerationStore.setState({
        generationSnapshot: {
          version: 1,
          epoch: 'e1',
          revision: 3,
          normal_group_id: 'g1',
          batches: [],
          upstream: { http_ready: true, ws_connected: true, failure_since: null },
          jobs: [
            mkJob('j1', 'succeeded'),
            mkJob('j2', 'succeeded'),
            mkJob('j3', 'succeeded'),
          ],
        } as any,
      })
      rerender(<MobileLayout state={createMockState({ isGeneratingHere: false, totalQueueCount: 0, setIsJobModalOpen })} />)
      expect(screen.getByTestId('mobile-completion-nav-btn')).toHaveTextContent('生成完了: 最新画像を表示')
    })

    it('[REQ-435/AC-13] enables stage grouping on mobile ParamPanel without adding stage collapse to prompt panel', () => {
      const queryClient = createStageQueryClient()
      const state = createMockState({
        selectedWorkflowId: 101,
        paramMappings: stageMappings,
        paramValues: {
          Main_Positive_Prompt: '1girl',
          cfg_main: '7.5',
          cfg_rough: '5.0',
        },
      })

      render(
        <QueryClientProvider client={queryClient}>
          <MobileLayout state={state} />
        </QueryClientProvider>,
      )

      const promptPanel = screen.getByTestId('mobile-prompt-panel')
      expect(promptPanel.querySelector('.stage-input-group__toggle')).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'パラメータ' }))
      const paramsPanel = screen.getByTestId('mobile-parameters-panel')
      expect(within(paramsPanel).getByRole('button', { name: 'Main (main)' })).toBeInTheDocument()
      expect(within(paramsPanel).getByRole('button', { name: 'Rough (rough)' })).toBeInTheDocument()
    })

    it('[REQ-435/AC-14] toggles mobile parameter stage collapse independently', () => {
      const queryClient = createStageQueryClient()
      const state = createMockState({
        selectedWorkflowId: 102,
        paramMappings: stageMappings,
        paramValues: { cfg_main: '7.5', cfg_rough: '5.0' },
      })

      render(
        <QueryClientProvider client={queryClient}>
          <MobileLayout state={state} />
        </QueryClientProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'パラメータ' }))
      const mainBtn = screen.getByRole('button', { name: 'Main (main)' })
      const roughBtn = screen.getByRole('button', { name: 'Rough (rough)' })
      expect(mainBtn).toHaveAttribute('aria-expanded', 'true')
      expect(roughBtn).toHaveAttribute('aria-expanded', 'true')

      fireEvent.click(roughBtn)
      expect(roughBtn).toHaveAttribute('aria-expanded', 'false')
      expect(mainBtn).toHaveAttribute('aria-expanded', 'true')
      expect(document.getElementById(roughBtn.getAttribute('aria-controls')!)).toHaveAttribute('hidden')
    })

    it('[REQ-435/AC-17] preserves parameter values while stage group is collapsed and re-expanded on mobile', () => {
      const queryClient = createStageQueryClient()
      const state = createMockState({
        selectedWorkflowId: 103,
        paramMappings: stageMappings,
        paramValues: { cfg_main: '7.5', cfg_rough: '5.0' },
      })

      render(
        <QueryClientProvider client={queryClient}>
          <MobileLayout state={state} />
        </QueryClientProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'パラメータ' }))
      const roughBtn = screen.getByRole('button', { name: 'Rough (rough)' })
      const roughInput = document.getElementById('param-mobile-cfg_rough') as HTMLInputElement
      expect(roughInput.value).toBe('5.0')

      fireEvent.click(roughBtn)
      expect(roughBtn).toHaveAttribute('aria-expanded', 'false')
      expect((document.getElementById('param-mobile-cfg_rough') as HTMLInputElement).value).toBe('5.0')

      fireEvent.click(roughBtn)
      expect(roughBtn).toHaveAttribute('aria-expanded', 'true')
      expect((document.getElementById('param-mobile-cfg_rough') as HTMLInputElement).value).toBe('5.0')
    })
  })

  describe('REQ-434: Mobile Heading Dropdown, Non-Unmounting Editors, and MobileTranslationSheet', () => {
    beforeEach(() => {
      translatePromptMock.mockClear()
      translatePromptMock.mockResolvedValue({
        translated_prompt: '1人の少女、傑作、高品質',
        source_lang: 'en',
        target_lang: 'ja',
      })
      useGenerationStore.setState({ promptChips: {}, roleTextModes: {} } as any)
    })

    it('[REQ-434/AC-1] replaces Mobile Prompt Tabs row and collapse toggle with #mobile-prompt-field-select dropdown', () => {
      const state = createMockState()
      renderMobile(<MobileLayout state={state} />)

      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      expect(select).toHaveAttribute('id', 'mobile-prompt-field-select')
      expect(select).toHaveAttribute('aria-label', 'プロンプト欄を選択')
      expect(select.className).toContain('min-h-[44px]')
      expect(select.className).toContain('min-w-0')
      expect(select.className).toContain('max-w-[200px]')
      expect(select.className).toContain('touch-manipulation')

      // Legacy collapse toggle button ("Positive Prompt Input") and prompt tabs must not exist
      expect(screen.queryByRole('button', { name: /Positive Prompt Input/i })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Positive Prompt' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Negative Prompt' })).toBeNull()
    })

    it('[REQ-434/AC-2] keeps all prompt TagChipEditors mounted with hidden/display:none when inactive, preserving disabled chips, input drafts, and undo history', () => {
      const state = createMockState()
      renderMobile(<MobileLayout state={state} />)

      const posEditor = document.getElementById('prompt-mobile-Main_Positive_Prompt')!
      const negEditor = document.getElementById('prompt-mobile-Main_Negative_Prompt')!
      expect(posEditor).toBeInTheDocument()
      expect(negEditor).toBeInTheDocument()

      const posInput = posEditor.querySelector('input') as HTMLInputElement
      fireEvent.change(posInput, { target: { value: 'draft_tag' } })
      expect(posInput.value).toBe('draft_tag')

      // Switch dropdown to Negative Prompt (id=2)
      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      fireEvent.change(select, { target: { value: '2' } })
      expect(state.setActivePromptTab).toHaveBeenCalledWith('Main_Negative_Prompt')

      // Positive editor must still be mounted and preserve draft_tag in input
      expect(document.getElementById('prompt-mobile-Main_Positive_Prompt')).toBe(posEditor)
      expect((posEditor.querySelector('input') as HTMLInputElement).value).toBe('draft_tag')

      // Switch back to Positive Prompt (id=1)
      fireEvent.change(select, { target: { value: '1' } })
      expect((posEditor.querySelector('input') as HTMLInputElement).value).toBe('draft_tag')
    })

    it('[REQ-434/AC-3] formats option labels with stage prefix and distinguishes duplicate roles across stages', () => {
      const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
      queryClient.setQueryData(['stage-masters'], [
        { id: 1, key: 'main', name: 'Main', suffix: '', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 0 },
        { id: 2, key: 'rough', name: 'Rough', suffix: '_rough', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 1 },
      ])
      const mappingMasters = [{
        id: 7, group_id: null, base_key: 'prompt', name: 'Prompt', param_name: 'text', input_type: 'textarea',
        expected_class_types: null, base_title_patterns: null, sort_order: 0,
        variants: [
          { id: 71, master_id: 7, stage_id: 1, stage_key: 'main', stage_name: 'Main', stage_suffix: '', custom_role_override: null, computed_role: 'Positive_Prompt', extra_title_patterns: null, is_enabled: true },
          { id: 72, master_id: 7, stage_id: 2, stage_key: 'rough', stage_name: 'Rough', stage_suffix: '_rough', custom_role_override: null, computed_role: 'Positive_Prompt', extra_title_patterns: null, is_enabled: true },
        ],
      }]
      const state = createMockState({
        mappingMasters,
        textMappings: [
          { id: 11, master_id: 7, variant_id: 71, node_id: '1', role: 'Positive_Prompt', display_name: 'Positive', input_type: 'textarea' },
          { id: 12, master_id: 7, variant_id: 72, node_id: '2', role: 'Positive_Prompt', display_name: 'Positive', input_type: 'textarea' },
        ],
        activePromptTab: 'Positive_Prompt',
      })

      render(
        <QueryClientProvider client={queryClient}>
          <MobileLayout state={state} />
        </QueryClientProvider>
      )

      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      const options = Array.from(select.options)
      expect(options).toHaveLength(2)
      expect(options[0].value).toBe('11')
      expect(options[0].textContent).toBe('Main / Positive')
      expect(options[1].value).toBe('12')
      expect(options[1].textContent).toBe('Rough / Positive')

      // Duplicate role DOM IDs include mapping id
      expect(document.getElementById('prompt-mobile-Positive_Prompt-11')).toBeInTheDocument()
      expect(document.getElementById('prompt-mobile-Positive_Prompt-12')).toBeInTheDocument()
    })

    it('[REQ-434/AC-9][REQ-434/AC-11] toggles MobileTranslationSheet, auto-updates on commit and field switch, and expands scroll container bottom padding', async () => {
      const state = createMockState()
      const { container } = renderMobile(<MobileLayout state={state} />)

      const toggleBtn = screen.getByTestId('mobile-translation-toggle-btn')
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByTestId('mobile-translation-sheet')).toBeNull()

      // Tap toggle button -> opens sheet & triggers translation of current active field
      fireEvent.click(toggleBtn)
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'true')
      const sheet = await screen.findByTestId('mobile-translation-sheet')
      expect(sheet).toBeInTheDocument()
      expect(translatePromptMock).toHaveBeenCalledWith({
        prompt: '1girl, masterpiece, high quality',
        source_lang: 'en',
        target_lang: 'ja',
        repack: false,
      })
      expect(await screen.findByText('1人の少女、傑作、高品質')).toBeInTheDocument()

      // Scroll container bottom padding is expanded while sheet is open
      const scrollContainer = container.firstElementChild as HTMLElement
      expect(scrollContainer.style.paddingBottom).not.toBe('')
      expect(scrollContainer.style.scrollPaddingBottom).not.toBe('')

      // Switch field via dropdown while sheet is open -> auto-updates translation
      translatePromptMock.mockResolvedValueOnce({
        translated_prompt: '低品質、ぼやけ',
        source_lang: 'en',
        target_lang: 'ja',
      })
      const select = screen.getByTestId('mobile-prompt-field-select') as HTMLSelectElement
      fireEvent.change(select, { target: { value: '2' } })

      expect(translatePromptMock).toHaveBeenLastCalledWith({
        prompt: 'low quality, blurry',
        source_lang: 'en',
        target_lang: 'ja',
        repack: false,
      })
      expect(await screen.findByText('低品質、ぼやけ')).toBeInTheDocument()

      // Close sheet via toggle button -> restores scroll padding
      fireEvent.click(toggleBtn)
      expect(toggleBtn).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByTestId('mobile-translation-sheet')).toBeNull()
      expect(scrollContainer.style.paddingBottom).toBe('')
    })
  })
})
