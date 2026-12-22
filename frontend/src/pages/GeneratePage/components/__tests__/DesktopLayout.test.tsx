import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DesktopLayout } from '../DesktopLayout'
import { useGenerationStore } from '../../../../store/useGenerationStore'
import { createTrialAvailabilityController } from '../../../../services/trialImageAvailability'
import { LS_KEYS } from '../../../../utils/localStorageKeys'

// Mock react-router-dom
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  useLocation: () => ({ pathname: '/' }),
}))

// Mock API client
const { translatePromptMock } = vi.hoisted(() => ({
  translatePromptMock: vi.fn().mockResolvedValue({
    translated_prompt: 'マスターピース、美しい少女',
    source_lang: 'en',
    target_lang: 'ja',
  }),
}))

vi.mock('../../../api/client', () => ({
  api: {
    workflows: { get: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) },
    bypassProfiles: { list: vi.fn().mockResolvedValue([]) },
  },
  translateApi: {
    translatePrompt: translatePromptMock,
  },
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
    bypassProfilesApi: {
      ...actual.bypassProfilesApi,
      list: vi.fn().mockResolvedValue([]),
    },
  }
})

vi.mock('../../../api/domains/workflows', () => ({
  bypassProfilesApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}))

vi.mock('../../../api/domains/stageMasters', () => ({
  stageMastersApi: { list: vi.fn().mockResolvedValue([
    { id: 1, key: 'main', name: 'Main', suffix: '', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 0 },
    { id: 2, key: 'rough', name: 'Rough', suffix: '_rough', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 1 },
  ]) },
}))

describe('DesktopLayout - REQ-339 Resource Monitor Relocation', () => {
  const availabilityControllers = new Set<{ dispose: () => void }>()
  const createAvailabilityController = () => {
    const controller = createTrialAvailabilityController(async () => ({ availability: 'present' as const }))
    availabilityControllers.add(controller)
    return controller
  }

  afterEach(() => {
    availabilityControllers.forEach((controller) => controller.dispose())
    availabilityControllers.clear()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    useGenerationStore.setState({
      systemStats: {
        cpu_pct: 25,
        ram_pct: 60,
        gpu_pct: 45,
        vram_pct: 70,
        ram_used_gb: 9.6,
        ram_total_gb: 16,
        vram_used_gb: 8.4,
        vram_total_gb: 12,
      },
    })
  })

  const createMockState = () => ({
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
    paramValues: {},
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
    sets: [{ id: 'set-1', name: 'Preset Alpha', checked: true }],
    activeSetId: 'set-1',
    removeSet: vi.fn(),
    toggleSetChecked: vi.fn(),
    setActiveSetId: vi.fn(),
    openPresetIds: ['set-1'],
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
    baseModels: [],
    updateWorkflowBaseModelMutation: { mutate: vi.fn() },
    setWorkflowManageMode: vi.fn(),
    workflows: [{ id: 1, name: 'Workflow A', target_base_model_id: 'sdxl' }],
    workflow: { id: 1, name: 'Workflow A', target_base_model_id: 'sdxl', json_body: '{}', mappings: [] },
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
    selectedIds: new Set(),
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
    generationStartTime: null,
    etaText: '未取得',
    actionQueueCount: 0,
    allQueueCount: 0,
    totalQueueCount: 0,
    showStrip: true,
    invalidMappings: [],
    textMappings: [],
    paramMappings: [],
    handleLoadSnapshot: vi.fn(),
    handleUpdateMapping: vi.fn(),
    handleGenerateSets: vi.fn(),
    handleOpenModalPreview: vi.fn(),
    getIsRoleCollapsed: vi.fn(() => false),
    setRoleCollapsed: vi.fn(),
    displayImages: [],
    renderStatusBar: () => null,
    generationSyncIssue: null,
    isAnimaMode: false,
    setIsAnimaMode: vi.fn(),
    promptTranslation: {},
    saveDefaultParamsMutation: { isPending: false },
    updateWorkflowMutation: { mutate: vi.fn() },
    handleSaveDefaultParams: vi.fn(),
    handleResetDefaultParams: vi.fn(),
  })

  const renderWithQueryClient = (ui: React.ReactElement) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
  }

  it('renders PageHeader with left clustering and ResourceHoverMonitor, removing preview HUD', () => {
    const state = createMockState()
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    // PageHeader contains Generate title
    const headerTitle = screen.getByText('Generate')
    expect(headerTitle).toBeInTheDocument()

    // Header container contains resource chips via ResourceHoverMonitor
    const header = headerTitle.closest('.bg-surface')
    expect(header).not.toBeNull()
    expect(screen.getByTestId('resource-hover-monitor')).toBeInTheDocument()
    expect(header).toHaveTextContent('CPU')
    expect(header).toHaveTextContent('RAM')
    expect(header).toHaveTextContent('GPU')
    expect(header).toHaveTextContent('VRAM')

    // AC-2: Left clustering elements present in header
    expect(screen.getByRole('combobox')).toHaveAttribute('id', 'workflow-select')
    expect(screen.getByRole('button', { name: 'ワークフロー設定' })).toBeInTheDocument()
    expect(screen.getByText('Anima特化')).toBeInTheDocument()
    expect(container.querySelector('#header-undo-btn')).toBeInTheDocument()
    expect(container.querySelector('#header-redo-btn')).toBeInTheDocument()

    // AC-5: No direct ComfyUI URL input in header
    expect(screen.queryByLabelText('ComfyUI URL（本体設定）')).toBeNull()
    expect(screen.queryByPlaceholderText('http://localhost:8188')).toBeNull()

    // Preview area (.bg-grid) does NOT contain absolute HUD overlay
    const previewGrid = container.querySelector('.bg-grid')
    expect(previewGrid).not.toBeNull()
    expect(previewGrid?.querySelector('.bg-\\[\\#18181C\\]\\/80')).toBeNull()
  })

  it('opens WorkflowActionsMenu and executes actions on click (AC-6)', () => {
    const handleSaveDefaultParams = vi.fn()
    const handleResetDefaultParams = vi.fn()
    const setWorkflowManageMode = vi.fn()
    const setRescanOpen = vi.fn()
    const mutateBaseModel = vi.fn()

    const state = createMockState()
    state.handleSaveDefaultParams = handleSaveDefaultParams
    state.handleResetDefaultParams = handleResetDefaultParams
    state.setWorkflowManageMode = setWorkflowManageMode
    state.setRescanOpen = setRescanOpen
    state.updateWorkflowBaseModelMutation = { mutate: mutateBaseModel } as any
    state.baseModels = [{ id: 10, name: 'SDXL 1.0' }] as any

    renderWithQueryClient(<DesktopLayout state={state as any} />)

    const menuBtn = screen.getByRole('button', { name: 'ワークフロー設定' })
    fireEvent.click(menuBtn)

    // Dropdown menu is open
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByText('ワークフロー個別設定')).toBeInTheDocument()

    // Test Save Defaults
    const saveBtn = screen.getByRole('button', { name: 'デフォルト保存' })
    fireEvent.click(saveBtn)
    expect(handleSaveDefaultParams).toHaveBeenCalledTimes(1)

    // Reopen menu for next action
    fireEvent.click(menuBtn)
    const resetBtn = screen.getByRole('button', { name: 'リセット' })
    fireEvent.click(resetBtn)
    expect(handleResetDefaultParams).toHaveBeenCalledTimes(1)

    // Reopen menu for rename
    fireEvent.click(menuBtn)
    const renameBtn = screen.getByRole('button', { name: '名前を変更' })
    fireEvent.click(renameBtn)
    expect(setWorkflowManageMode).toHaveBeenCalledWith('rename')

    // Reopen menu for duplicate
    fireEvent.click(menuBtn)
    const copyBtn = screen.getByRole('button', { name: '複製' })
    fireEvent.click(copyBtn)
    expect(setWorkflowManageMode).toHaveBeenCalledWith('copy')

    // Reopen menu for rescan
    fireEvent.click(menuBtn)
    const rescanBtn = screen.getByRole('button', { name: 'ノード再スキャン' })
    fireEvent.click(rescanBtn)
    expect(setRescanOpen).toHaveBeenCalledWith(true)

    // Reopen menu for base model update
    fireEvent.click(menuBtn)
    const baseModelSelect = screen.getByLabelText('ベースモデル')
    fireEvent.change(baseModelSelect, { target: { value: '10' } })
    expect(mutateBaseModel).toHaveBeenCalledWith({ id: 1, target_base_model_id: 10 })
  })

  it('keeps prompt and controls in independent stage scroll roots and groups prompts by stage', async () => {
    const state = createMockState()
    useGenerationStore.setState({ roleTextModes: { Rough_Positive_Prompt: true } } as any)
    state.paramValues = {
      Main_Positive_Prompt: 'main original',
      Rough_Positive_Prompt: '',
    }
    state.mappingMasters = [{
      id: 7, group_id: null, base_key: 'prompt', name: 'Prompt', param_name: 'text', input_type: 'textarea',
      expected_class_types: null, base_title_patterns: null, sort_order: 0,
      variants: [
        { id: 71, master_id: 7, stage_id: 1, stage_key: 'main', stage_name: 'Main', stage_suffix: '', custom_role_override: null, computed_role: 'Main_Positive_Prompt', extra_title_patterns: null, is_enabled: true },
        { id: 72, master_id: 7, stage_id: 2, stage_key: 'rough', stage_name: 'Rough', stage_suffix: '_rough', custom_role_override: null, computed_role: 'Rough_Positive_Prompt', extra_title_patterns: null, is_enabled: true },
      ],
    }] as any
    state.textMappings = [
      { id: 11, master_id: 7, variant_id: 71, node_id: '1', role: 'Main_Positive_Prompt', param_name: 'text', input_type: 'textarea', display_name: 'Main Prompt' },
      { id: 12, master_id: 7, variant_id: 72, node_id: '2', role: 'Rough_Positive_Prompt', param_name: 'text', input_type: 'textarea', display_name: 'Rough Prompt' },
    ] as any

    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)
    const promptRoot = container.querySelector('#desktop-prompt-scroll')
    const controlsRoot = container.querySelector('#desktop-controls-scroll')
    expect(promptRoot).toHaveAttribute('data-stage-scroll-root', '')
    expect(promptRoot).toHaveClass('stage-input-scroll-root')
    expect(controlsRoot).toHaveAttribute('data-stage-scroll-root', '')
    expect(controlsRoot).toHaveClass('stage-input-scroll-root')
    expect(promptRoot).not.toBe(controlsRoot)
    expect(controlsRoot?.querySelector('.rounded-lg.border')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Main (main)' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Rough (rough)' })).toBeInTheDocument()
    expect(container.querySelectorAll('.stage-input-group')).toHaveLength(2)

    const roughInput = container.querySelector<HTMLTextAreaElement>('#prompt-Rough_Positive_Prompt textarea')
    expect(roughInput).not.toBeNull()
    fireEvent.change(roughInput!, { target: { value: 'rough edited' } })
    expect(state.setParamValues).toHaveBeenCalledWith({
      Main_Positive_Prompt: 'main original',
      Rough_Positive_Prompt: 'rough edited',
    })
  })

  it('[REQ-432/AC-2] status bar distinguishes external and unattributed wait reasons', () => {
    useGenerationStore.setState({
      vramWaitStatus: { isWaiting: true, freeGb: 3.0, requiredGb: 6.0, waitDurationSec: 3, reason: 'unattributed' },
    })
    const first = renderWithQueryClient(<DesktopLayout state={createMockState() as any} />)
    expect(screen.getByText('VRAM解放待ち（占有元を判別できません）')).toBeInTheDocument()
    expect(screen.queryByText('VRAM解放待ち（他プロセスの終了待機中）')).toBeNull()
    first.unmount()

    useGenerationStore.setState({
      vramWaitStatus: { isWaiting: true, freeGb: 3.0, requiredGb: 6.0, waitDurationSec: 3, reason: 'external' },
    })
    renderWithQueryClient(<DesktopLayout state={createMockState() as any} />)
    expect(screen.getByText('VRAM解放待ち（他プロセスの終了待機中）')).toBeInTheDocument()
    expect(screen.queryByText('VRAM解放待ち（占有元を判別できません）')).toBeNull()
  })

  it('[REQ-383/AC-12] clicking tile in desktop preview invokes onOpenModal', () => {
    const state = createMockState()
    state.displayImages = ['img-1', 'img-2']
    state.selectedImg = 'img-1'
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    const btn = container.querySelector('[aria-label="画像 img-1 を開く"]') as HTMLButtonElement
    expect(btn).not.toBeNull()
    fireEvent.click(btn)

    expect(state.setSelectedImg).toHaveBeenCalledWith('img-1')
    expect(state.handleOpenModalPreview).toHaveBeenCalledWith('img-1')
  })

  const reelTiles = (container: HTMLElement) =>
    Array.from(container.querySelectorAll<HTMLElement>('[data-generate-reel-tile="true"]'))

  it('[REQ-440/AC-1] renders the selected image at its real index without inserting it at LATEST', () => {
    const state = createMockState()
    state.displayImages = ['a', 'b', 'c', 'd']
    state.selectedImg = 'c'
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    const tiles = reelTiles(container)
    expect(tiles).toHaveLength(4)
    expect(container.querySelector('[data-generate-reel-tile="true"][data-index="2"]')).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('[data-generate-reel-tile="true"][data-index="0"] [aria-label="画像 a を開く"]')).not.toBeNull()
  })

  it('[REQ-440/AC-2] highlights the listed tile by identity when the selected URL differs only by t', () => {
    const state = createMockState()
    state.displayImages = [
      '/api/comfy/view?filename=a.png&subfolder=&type=output',
      '/api/comfy/view?filename=b.png&subfolder=&type=output',
    ]
    state.selectedImg = '/api/comfy/view?filename=b.png&subfolder=&type=output&t=p1'
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    expect(reelTiles(container)).toHaveLength(2)
    expect(container.querySelector('[data-generate-reel-tile="true"][data-index="1"]')).toHaveAttribute('aria-selected', 'true')
  })

  it('[REQ-440/AC-3] does not insert an unlisted selected image into the reel', () => {
    const state = createMockState()
    state.displayImages = ['a', 'b']
    state.selectedImg = 'gone'
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    const tiles = reelTiles(container)
    expect(tiles).toHaveLength(2)
    expect(container.querySelector('[aria-label="画像 gone を開く"]')).toBeNull()
    expect(tiles.filter((tile) => tile.getAttribute('aria-selected') === 'true')).toHaveLength(0)
  })

  it('[REQ-440/AC-6] opens the tapped tile on the first tap while another image is selected', () => {
    const state = createMockState()
    state.displayImages = ['img-1', 'img-2']
    state.selectedImg = 'img-1'
    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    fireEvent.click(container.querySelector('[aria-label="画像 img-2 を開く"]') as HTMLButtonElement)

    expect(state.setSelectedImg).toHaveBeenCalledWith('img-2')
    expect(state.handleOpenModalPreview).toHaveBeenCalledTimes(1)
    expect(state.handleOpenModalPreview).toHaveBeenCalledWith('img-2')
  })

  it('[REQ-383/AC-13] preserves history bulk actions and snapshot tab switching in desktop layout', () => {
    const state = createMockState()
    state.displayImages = ['img-1', 'img-2']
    state.showStrip = true
    state.isMultiSelectMode = true
    state.selectedIds = new Set(['img-1'])

    const { container } = renderWithQueryClient(<DesktopLayout state={state as any} />)

    // Expand history
    const historyToggle = container.querySelector('[data-generate-reel-history-toggle="true"]') as HTMLButtonElement
    expect(historyToggle).not.toBeNull()
    fireEvent.click(historyToggle)

    // Verify history pane is visible
    const historyPane = container.querySelector('[data-generate-reel-history-pane="true"]')
    expect(historyPane).not.toBeNull()

    // Test snapshot tab switching
    const snapshotsTab = screen.getByRole('button', { name: /スナップショット/ })
    fireEvent.click(snapshotsTab)
    expect(state.setThumbnailTab).toHaveBeenCalledWith('snapshots')

    // Test save snapshot button in action bar
    const saveBtn = container.querySelector('#save-snapshot-btn') as HTMLButtonElement
    expect(saveBtn).not.toBeNull()
    expect(saveBtn.disabled).toBe(false)
    fireEvent.click(saveBtn)
    expect(state.setIsSaveModalOpen).toHaveBeenCalledWith(true)
  })

  describe('REQ-425 Prompt Template Split Editor Integration', () => {
    const templateConfig = {
      template_id: 1,
      output_groups: [
        {
          id: 'grp-positive',
          name: 'Main Positive',
          target_role: 'Main_Positive_Prompt',
          block_ids: ['blk-name', 'blk-clothes'],
          repeat_filter: { mode: 'all' as const },
        },
      ],
      template_snapshot: {
        sections: [
          {
            id: 'sec-char',
            name: 'Character',
            is_repeatable: true,
            blocks: [
              { id: 'blk-name', label: 'Character Name', default_value: 'alice' },
              { id: 'blk-clothes', label: 'Upper Clothes', default_value: 'shirt' },
            ],
          },
        ],
      },
    }

    const templateMappings = [
      { id: 1, master_id: 1, node_id: '1', role: 'Main_Positive_Prompt', display_name: 'Positive Prompt', input_type: 'textarea' as const },
      { id: 2, master_id: 2, node_id: '2', role: 'Main_Negative_Prompt', display_name: 'Negative Prompt', input_type: 'textarea' as const },
    ]

    it('[REQ-425/AC-4] renders split editor for assigned roles and single TagChipEditor for unassigned roles', () => {
      const state = createMockState()
      state.workflow = {
        ...state.workflow,
        prompt_template_config: templateConfig,
        mappings: templateMappings,
      } as any
      state.textMappings = templateMappings as any

      renderWithQueryClient(<DesktopLayout state={state as any} />)

      // Split editor should be present
      expect(screen.getByTestId('prompt-template-split-editor')).toBeInTheDocument()

      // Positive prompt mapping was assigned to grp-positive so it should NOT be in conventional mappings
      expect(screen.queryByRole('button', { name: 'Positive Prompt' })).toBeNull()

      // Negative prompt mapping was unassigned so it MUST be present as conventional mapping
      expect(screen.getByRole('button', { name: 'Negative Prompt' })).toBeInTheDocument()
      expect(document.getElementById('prompt-Main_Negative_Prompt')).toBeInTheDocument()
    })

    it('[REQ-425/AC-5] allows adding repeat instance and removing it without leaving empty gap', () => {
      const state = createMockState()
      state.workflow = {
        ...state.workflow,
        prompt_template_config: templateConfig,
        mappings: templateMappings,
      } as any
      state.textMappings = templateMappings as any

      const { rerender } = renderWithQueryClient(<DesktopLayout state={state as any} />)

      // Initial instance #1 should be present
      expect(screen.getByTestId('section-instance-sec-char-0')).toBeInTheDocument()
      expect(screen.queryByTestId('section-instance-sec-char-1')).toBeNull()

      // Click add instance button
      const addBtn = screen.getByTestId('add-instance-sec-char')
      fireEvent.click(addBtn)

      // setParamValues was called with new serialized state containing 2 instances
      expect(state.setParamValues).toHaveBeenCalled()
      const callArg = state.setParamValues.mock.calls[0][0]
      expect(callArg.__prompt_template_state_v1).toBeDefined()
      const parsed = JSON.parse(callArg.__prompt_template_state_v1)
      expect(parsed.sections['sec-char'].instances.length).toBe(2)

      // Simulate re-render with updated paramValues
      state.paramValues = callArg
      rerender(
        <QueryClientProvider client={new QueryClient()}>
          <DesktopLayout state={state as any} />
        </QueryClientProvider>
      )

      expect(screen.getByTestId('section-instance-sec-char-0')).toBeInTheDocument()
      expect(screen.getByTestId('section-instance-sec-char-1')).toBeInTheDocument()

      // Click remove button on instance 1 (the 2nd instance)
      const removeBtn = screen.getByTestId('remove-instance-sec-char-1')
      fireEvent.click(removeBtn)

      expect(state.setParamValues).toHaveBeenCalledTimes(2)
      const callArg2 = state.setParamValues.mock.calls[1][0]
      const parsed2 = JSON.parse(callArg2.__prompt_template_state_v1)
      expect(parsed2.sections['sec-char'].instances.length).toBe(1)
    })

    it('[REQ-425/AC-9] renders all mappings as conventional inputs when prompt template is inactive', () => {
      const state = createMockState()
      state.workflow = {
        ...state.workflow,
        prompt_template_config: null,
        mappings: templateMappings,
      } as any
      state.textMappings = templateMappings as any

      renderWithQueryClient(<DesktopLayout state={state as any} />)

      // Split editor should NOT be rendered
      expect(screen.queryByTestId('prompt-template-split-editor')).toBeNull()

      // Both Positive and Negative prompts rendered as conventional inputs
      expect(screen.getByRole('button', { name: 'Positive Prompt' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Negative Prompt' })).toBeInTheDocument()
    })
  })

  describe('REQ-435 Desktop Stage Collapse & Status Bar Preservation', () => {
    const stageMasters = [
      { id: 1, key: 'main', name: 'Main', suffix: '', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 0 },
      { id: 2, key: 'rough', name: 'Rough', suffix: '_rough', search_keywords: [], previous_suffixes: [], is_builtin: true, is_active: true, sort_order: 1 },
    ]
    const stageMappingMasters = [
      {
        id: 7, group_id: null, base_key: 'prompt', name: 'Prompt', param_name: 'text', input_type: 'textarea',
        expected_class_types: null, base_title_patterns: null, sort_order: 0,
        variants: [
          { id: 71, master_id: 7, stage_id: 1, stage_key: 'main', stage_name: 'Main', stage_suffix: '', custom_role_override: null, computed_role: 'Main_Positive_Prompt', extra_title_patterns: null, is_enabled: true },
          { id: 72, master_id: 7, stage_id: 2, stage_key: 'rough', stage_name: 'Rough', stage_suffix: '_rough', custom_role_override: null, computed_role: 'Rough_Positive_Prompt', extra_title_patterns: null, is_enabled: true },
        ],
      },
      {
        id: 8, group_id: null, base_key: 'steps', name: 'Steps', param_name: 'steps', input_type: 'int',
        expected_class_types: null, base_title_patterns: null, sort_order: 1,
        variants: [
          { id: 81, master_id: 8, stage_id: 1, stage_key: 'main', stage_name: 'Main', stage_suffix: '', custom_role_override: null, computed_role: 'Sampler_Steps', extra_title_patterns: null, is_enabled: true },
          { id: 82, master_id: 8, stage_id: 2, stage_key: 'rough', stage_name: 'Rough', stage_suffix: '_rough', custom_role_override: null, computed_role: 'Sampler_Steps_rough', extra_title_patterns: null, is_enabled: true },
        ],
      },
    ]

    const renderWithStageData = (ui: React.ReactElement) => {
      const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
      queryClient.setQueryData(['stage-masters'], stageMasters)
      queryClient.setQueryData(['mapping-masters'], stageMappingMasters)
      return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
    }

    const createStageState = () => {
      const state = createMockState()
      useGenerationStore.setState({ roleTextModes: { Main_Positive_Prompt: true, Rough_Positive_Prompt: true } } as any)
      state.selectedWorkflowId = 42
      state.workflow = { id: 42, name: 'Workflow 42', target_base_model_id: 'sdxl', json_body: '{}', mappings: [] } as any
      state.mappingMasters = stageMappingMasters as any
      state.textMappings = [
        { id: 11, master_id: 7, variant_id: 71, node_id: '1', role: 'Main_Positive_Prompt', param_name: 'text', input_type: 'textarea', display_name: 'Main Prompt' },
        { id: 12, master_id: 7, variant_id: 72, node_id: '2', role: 'Rough_Positive_Prompt', param_name: 'text', input_type: 'textarea', display_name: 'Rough Prompt' },
      ] as any
      state.paramMappings = [
        { id: 21, master_id: 8, variant_id: 81, node_id: '3', role: 'Sampler_Steps', param_name: 'steps', input_type: 'int', display_name: 'Main Steps', default_value: 20 },
        { id: 22, master_id: 8, variant_id: 82, node_id: '4', role: 'Sampler_Steps_rough', param_name: 'steps', input_type: 'int', display_name: 'Rough Steps', default_value: 12 },
      ] as any
      state.paramValues = {
        Main_Positive_Prompt: 'main prompt text',
        Rough_Positive_Prompt: 'rough preserved text',
        Sampler_Steps: '25',
        Sampler_Steps_rough: '14',
      }
      return state
    }

    beforeEach(() => {
      localStorage.clear()
      useGenerationStore.setState({ promptChips: {}, roleTextModes: {}, generationStartTime: null, nodeProgress: null, generationSnapshot: null, vramWaitStatus: null } as any)
    })

    it('[REQ-435/AC-9] preserves Desktop renderStatusBar progress display in idle and generating states', () => {
      const idleState = createMockState()
      const idleRender = renderWithQueryClient(<DesktopLayout state={idleState as any} />)
      expect(screen.getByText('Ready')).toBeInTheDocument()
      expect(screen.getByText('0%')).toBeInTheDocument()
      idleRender.unmount()

      useGenerationStore.setState({
        generationStartTime: Date.now() - 10_000,
        nodeProgress: { nodeName: 'KSampler', percentage: 40 },
      } as any)
      const activeState = createMockState()
      activeState.isGeneratingHere = true
      activeState.progress = { value: 4, max: 10, percentage: 40 } as any
      renderWithQueryClient(<DesktopLayout state={activeState as any} />)

      expect(screen.getByText(/全体進捗:/)).toBeInTheDocument()
      expect(screen.getByText('実行中: KSampler')).toBeInTheDocument()
      expect(screen.getByText(/経過時間:/)).toBeInTheDocument()
      expect(screen.getByText(/残り約:/)).toBeInTheDocument()
    })

    it('[REQ-435/AC-14] toggles and persists collapse state independently for prompt and parameter stage groups', () => {
      const state = createStageState()
      const { container } = renderWithStageData(<DesktopLayout state={state as any} />)

      const promptRoot = container.querySelector('#desktop-prompt-scroll') as HTMLElement
      const controlsRoot = container.querySelector('#desktop-controls-scroll') as HTMLElement
      const promptRoughToggle = promptRoot.querySelector('section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement
      const paramRoughToggle = controlsRoot.querySelector('section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement

      expect(promptRoughToggle).toBeTruthy()
      expect(paramRoughToggle).toBeTruthy()
      expect(promptRoughToggle).toHaveAttribute('aria-expanded', 'true')
      expect(paramRoughToggle).toHaveAttribute('aria-expanded', 'true')

      fireEvent.click(promptRoughToggle)
      expect(promptRoughToggle).toHaveAttribute('aria-expanded', 'false')
      expect(promptRoot.querySelector('section[data-stage-key="rough"] .stage-input-group__body')).toHaveAttribute('hidden')
      expect(paramRoughToggle).toHaveAttribute('aria-expanded', 'true')

      fireEvent.click(paramRoughToggle)
      expect(paramRoughToggle).toHaveAttribute('aria-expanded', 'false')
      expect(controlsRoot.querySelector('section[data-stage-key="rough"] .stage-input-group__body')).toHaveAttribute('hidden')

      const stored = JSON.parse(localStorage.getItem(LS_KEYS.STAGE_COLLAPSED_STATE) || '{}')
      expect(stored.version).toBe(1)
      expect(stored.collapsed['42:prompt']).toHaveLength(1)
      expect(stored.collapsed['42:parameters']).toHaveLength(1)
    })

    it('[REQ-435/AC-16] restores collapsed prompt and parameter stage states after unmount and remount', () => {
      const state = createStageState()
      const first = renderWithStageData(<DesktopLayout state={state as any} />)
      const promptRoughToggle1 = first.container.querySelector('#desktop-prompt-scroll section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement
      const paramMainToggle1 = first.container.querySelector('#desktop-controls-scroll section[data-stage-key="main"] button.stage-input-group__toggle') as HTMLButtonElement

      fireEvent.click(promptRoughToggle1)
      fireEvent.click(paramMainToggle1)
      first.unmount()

      const second = renderWithStageData(<DesktopLayout state={createStageState() as any} />)
      const promptRoughToggle2 = second.container.querySelector('#desktop-prompt-scroll section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement
      const promptMainToggle2 = second.container.querySelector('#desktop-prompt-scroll section[data-stage-key="main"] button.stage-input-group__toggle') as HTMLButtonElement
      const paramMainToggle2 = second.container.querySelector('#desktop-controls-scroll section[data-stage-key="main"] button.stage-input-group__toggle') as HTMLButtonElement
      const paramRoughToggle2 = second.container.querySelector('#desktop-controls-scroll section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement

      expect(promptRoughToggle2).toHaveAttribute('aria-expanded', 'false')
      expect(promptMainToggle2).toHaveAttribute('aria-expanded', 'true')
      expect(paramMainToggle2).toHaveAttribute('aria-expanded', 'false')
      expect(paramRoughToggle2).toHaveAttribute('aria-expanded', 'true')
    })

    it('[REQ-435/AC-17] preserves input values inside collapsed prompt and parameter stages across collapse and expand', () => {
      const state = createStageState()
      const { container } = renderWithStageData(<DesktopLayout state={state as any} />)

      const promptRoughToggle = container.querySelector('#desktop-prompt-scroll section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement
      const paramRoughToggle = container.querySelector('#desktop-controls-scroll section[data-stage-key="rough"] button.stage-input-group__toggle') as HTMLButtonElement
      const promptTextarea = container.querySelector('#prompt-Rough_Positive_Prompt textarea') as HTMLTextAreaElement
      const paramInput = container.querySelector('#desktop-controls-scroll section[data-stage-key="rough"] input') as HTMLInputElement

      expect(promptTextarea.value).toBe('rough preserved text')
      expect(paramInput.value).toBe('14')

      fireEvent.click(promptRoughToggle)
      fireEvent.click(paramRoughToggle)
      expect(promptRoughToggle).toHaveAttribute('aria-expanded', 'false')
      expect(paramRoughToggle).toHaveAttribute('aria-expanded', 'false')
      expect((container.querySelector('#prompt-Rough_Positive_Prompt textarea') as HTMLTextAreaElement).value).toBe('rough preserved text')
      expect((container.querySelector('#desktop-controls-scroll section[data-stage-key="rough"] input') as HTMLInputElement).value).toBe('14')

      fireEvent.click(promptRoughToggle)
      fireEvent.click(paramRoughToggle)
      expect(promptRoughToggle).toHaveAttribute('aria-expanded', 'true')
      expect(paramRoughToggle).toHaveAttribute('aria-expanded', 'true')
      expect((container.querySelector('#prompt-Rough_Positive_Prompt textarea') as HTMLTextAreaElement).value).toBe('rough preserved text')
      expect((container.querySelector('#desktop-controls-scroll section[data-stage-key="rough"] input') as HTMLInputElement).value).toBe('14')
    })
  })

  describe('REQ-434: Desktop Translation Panel & Legacy Translation Removal', () => {
    beforeEach(() => {
      translatePromptMock.mockClear()
      translatePromptMock.mockResolvedValue({
        translated_prompt: 'マスターピース、美しい少女',
        source_lang: 'en',
        target_lang: 'ja',
      })
      useGenerationStore.setState({ promptChips: {}, roleTextModes: {} } as any)
    })

    const createDesktopPromptState = () => {
      const state = createMockState()
      delete (state as any).promptTranslation
      state.textMappings = [
        { id: 1, master_id: 1, node_id: '1', role: 'Main_Positive_Prompt', display_name: 'Positive Prompt', input_type: 'textarea' },
        { id: 2, master_id: 2, node_id: '2', role: 'Main_Negative_Prompt', display_name: 'Negative Prompt', input_type: 'textarea' },
      ] as any
      state.paramValues = {
        Main_Positive_Prompt: 'masterpiece, beautiful girl',
        Main_Negative_Prompt: 'lowres, bad anatomy',
      }
      return state
    }

    it('[REQ-434/AC-4][REQ-434/AC-5] removes legacy 翻訳 button from Desktop prompt toolbars and PromptTemplateSplitEditor', () => {
      const state = createDesktopPromptState()
      state.workflow = {
        ...state.workflow,
        prompt_template_config: {
          template_id: 1,
          output_groups: [
            {
              id: 'grp-pos',
              name: 'Pos',
              target_role: 'Main_Positive_Prompt',
              block_ids: ['blk-1'],
              repeat_filter: { mode: 'all' as const },
            },
          ],
          template_snapshot: {
            sections: [
              {
                id: 'sec-1',
                name: 'Sec',
                is_repeatable: false,
                blocks: [{ id: 'blk-1', label: 'Block 1', default_value: '1girl' }],
              },
            ],
          },
        },
      } as any

      renderWithQueryClient(<DesktopLayout state={state as any} />)

      expect(screen.queryByRole('button', { name: '翻訳' })).toBeNull()
    })

    it('[REQ-434/AC-6][REQ-434/AC-7][REQ-434/AC-8] opens PromptTranslationPanel on editor focus, updates on tag commit, keeps panel open when focus moves into panel, and closes when focus leaves both', async () => {
      const state = createDesktopPromptState()
      renderWithQueryClient(<DesktopLayout state={state as any} />)

      expect(screen.queryByTestId('desktop-translation-panel')).toBeNull()

      const posEditor = document.getElementById('prompt-Main_Positive_Prompt')!
      const tagInput = posEditor.querySelector('input') as HTMLInputElement
      expect(tagInput).not.toBeNull()

      // Focus editor -> panel opens and translates initial effective text
      fireEvent.focus(tagInput)

      const panel = await screen.findByTestId('desktop-translation-panel')
      expect(panel).toBeInTheDocument()
      expect(panel).toHaveTextContent('Positive Prompt')
      expect(translatePromptMock).toHaveBeenCalledWith({
        prompt: 'masterpiece, beautiful girl',
        source_lang: 'en',
        target_lang: 'ja',
        repack: false,
      })
      expect(await screen.findByText('マスターピース、美しい少女')).toBeInTheDocument()

      // Commit new tag -> triggers automatic re-translation
      translatePromptMock.mockResolvedValueOnce({
        translated_prompt: 'マスターピース、美しい少女、笑顔',
        source_lang: 'en',
        target_lang: 'ja',
      })
      fireEvent.change(tagInput, { target: { value: 'smile' } })
      fireEvent.keyDown(tagInput, { key: 'Enter' })

      expect(translatePromptMock).toHaveBeenLastCalledWith({
        prompt: 'masterpiece, beautiful girl, smile',
        source_lang: 'en',
        target_lang: 'ja',
        repack: false,
      })
      expect(await screen.findByText('マスターピース、美しい少女、笑顔')).toBeInTheDocument()

      // Focus moving into panel (e.g., copy button) must NOT close the panel
      const copyBtn = panel.querySelector('button') as HTMLButtonElement
      copyBtn.focus()
      fireEvent.blur(tagInput, { relatedTarget: copyBtn })
      expect(screen.getByTestId('desktop-translation-panel')).toBeInTheDocument()

      // Focus leaving panel to outside element closes the panel
      const outsideBtn = document.getElementById('generate-btn') as HTMLButtonElement
      outsideBtn.focus()
      fireEvent.blur(copyBtn, { relatedTarget: outsideBtn })
      expect(screen.queryByTestId('desktop-translation-panel')).toBeNull()
    })

    it('[REQ-434/AC-20] preserves section clipboard, Add Asset, and text mode toggle in DesktopLayout', () => {
      const state = createDesktopPromptState()
      renderWithQueryClient(<DesktopLayout state={state as any} />)

      expect(screen.getByRole('button', { name: 'プロンプトをコピー (Main_Positive_Prompt)' })).toBeInTheDocument()
      const addAssetBtn = document.getElementById('add-asset-btn-Main_Positive_Prompt')!
      fireEvent.click(addAssetBtn)
      expect(state.setOpenAddAssetRole).toHaveBeenCalledWith('Main_Positive_Prompt')

      const posEditor = document.getElementById('prompt-Main_Positive_Prompt')!
      const modeToggle = posEditor.querySelector('button')!
      expect(posEditor).toHaveTextContent('テキスト入力モード切替')
      expect(modeToggle).toBeInTheDocument()
    })
  })
})
