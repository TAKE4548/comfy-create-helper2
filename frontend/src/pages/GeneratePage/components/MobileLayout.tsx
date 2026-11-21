import { useState, useEffect, useCallback, useRef, useMemo, useContext } from 'react'
import { QueryClient, QueryClientProvider, QueryClientContext } from '@tanstack/react-query'
import type { WorkflowMapping } from '../../../api/types'
import { useGenerationStore } from '../../../store/useGenerationStore'
import { useAppLifecycleSync } from '../../../hooks/useAppLifecycleSync'
import {
  Library, Loader2, Redo2, Plus, Undo2,
  Zap, Camera, AlertTriangle
} from 'lucide-react'
import type { useGeneratePageState } from '../hooks/useGeneratePageState'
import { PageHeader } from '../../../components/common/PageHeader'
import { WorkflowActionsMenu } from './WorkflowActionsMenu'
import { AddAssetModal } from './AddAssetModal'
import { AppliedAssetChips } from './AppliedAssetChips'
import { AuditPanel } from './AuditPanel'
import { MappingErrorPanel } from './MappingErrorPanel'
import { ParamPanel } from './ParamPanel'
import { TagChipEditor } from '../../../components/TagChipEditor'
import { chipsToString } from '../../../components/TagChipEditor/useChipParser'
import { PromptSectionClipboardMenu } from './PromptSectionClipboardMenu'
import { PromptTemplateSplitEditor } from './PromptTemplateSplitEditor'
import { isWorkflowTemplateActive } from '../../../utils/promptTemplateEngine'
import { GenerateModalsOverlay } from '../sections/GenerateModalsOverlay'
import { GenerationGallerySection } from '../sections/GenerationGallerySection'
import { MobileImageSheet } from './MobileImageSheet'
import { MobileTranslationSheet, clampSheetHeight } from './MobileTranslationSheet'
import { useFieldTranslation } from '../hooks/useFieldTranslation'
import { useMappingStageGroups } from '../../../hooks/useMappingStageGroups'
import { generateNextProfileName } from '../../../utils/profileUtils'
import { useSystemStats } from '../../../hooks/useSystemStats'
import { isActiveJobStatus, selectMobileOverallProgress, selectProgress, selectUnconfirmedJobs, selectWait } from '../../../utils/generationSelectors'

import { useGalleryInteraction } from '../hooks/useGalleryInteraction'
import { PresetTabItem } from './PresetTabItem'
import { PresetTabCloseMenu, type PresetTabCloseCounts } from './PresetTabCloseMenu'
import { createPresetTabClosePlan, type PresetTabCloseMode } from '../../../store/presetTabClose'

type StateProps = ReturnType<typeof useGeneratePageState>

const fallbackMobileQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

export const MobileLayout = ({
  state,
}: {
  state: StateProps
}) => {
  const existingQueryClient = useContext(QueryClientContext)
  if (!existingQueryClient) {
    return (
      <QueryClientProvider client={fallbackMobileQueryClient}>
        <MobileLayoutInner state={state} />
      </QueryClientProvider>
    )
  }
  return <MobileLayoutInner state={state} />
}

const MobileLayoutInner = ({
  state,
}: {
  state: StateProps
}) => {
  useSystemStats()
  const {
    isConnected, isGenerating, progress,
    selectedWorkflowId, setSelectedWorkflowId,
    paramValues, setParamValues,
    batchSize, setBatchSize, seedMode, setSeedMode, seed, setSeed,
    selectedImg, setSelectedImg,
    appliedAssets,
    addAppliedAsset,
    toggleAppliedAsset, removeAppliedAsset,
    activeBatch,
    sets, activeSetId, removeSet,
    toggleSetChecked,
    openPresetIds, undo, redo, canUndo, canRedo,
    
    // state properties
    activePromptTab, setActivePromptTab,
    setRescanOpen,
    selectedMasters, setSelectedMasters,
    openAddAssetRole, setOpenAddAssetRole,
    setIsJobModalOpen,
    setIsPresetManagerOpen,
    handleSelectPresetTab,
    handleClosePresetTabs,
    isPresetTabsClosing,
    baseModels,
    updateWorkflowBaseModelMutation,
    setWorkflowManageMode,
    
    // queries & derived state
    workflows,
    workflow,
    mappingMasters,
    loras,
    paramTypeMasters,
    tagSets,
    presets,
    comfyObjectInfo,
    sortedDisplayImages,
    isMultiSelectMode,
    selectedIds,
    handleItemClick,
    getLongPressHandlers,
    isSelected,
    exitMultiSelectMode,
    selectAll,
    clearSelection,
    setIsSaveModalOpen,
    auditOpen, setAuditOpen,
    auditIntent, setAuditIntent,
    auditTypes, setAuditTypes,
    auditResult, auditStatus, runAudit,
    dragOver, handleFileSelect, handleDragOver, handleDragLeave, handleDrop,
    isGeneratingHere,
    isOtherSessionGenerating,
    allQueueCount,
    totalQueueCount,
    invalidMappings, textMappings, paramMappings,
    
    // handlers
    openSnapshotRestoreModal,
    handleUpdateMapping,
    handleGenerateSets,
    setRoleCollapsed,
    handleSaveDefaultParams,
    handleResetDefaultParams,
    saveDefaultParamsMutation,
    updateWorkflowMutation,
    isAnimaMode,
    setIsAnimaMode,
  } = state

  const [showCopyModal, setShowCopyModal] = useState(false)
  const [newSetName, setNewSetName] = useState('')
  const [copySourceId, setCopySourceId] = useState<string | number>('default')
  const [menu, setMenu] = useState<{ id: string | number; name: string; anchor: HTMLElement; ignoreReleaseClick: boolean } | null>(null)
  const [menuRestore, setMenuRestore] = useState<HTMLElement | null>(null)
  const menuInput = { selectedWorkflowId, sets, openPresetIds, activeSetId }
  const menuCounts: PresetTabCloseCounts = { others: 0, left: 0, right: 0 }
  if (menu) for (const mode of ['others', 'left', 'right'] as const) menuCounts[mode] = createPresetTabClosePlan(menuInput, menu.id, mode)?.targetIds.length ?? 0
  const closeTabsFromMenu = async (mode: PresetTabCloseMode) => {
    if (!menu || isPresetTabsClosing) return
    const triggerId = menu.id
    setMenu(null)
    await handleClosePresetTabs(triggerId, mode)
  }
  const closeSingleFromMenu = () => {
    if (!menu || isPresetTabsClosing) return
    const triggerId = menu.id
    setMenu(null)
    removeSet(triggerId)
  }
  const [saveAsTagSetRole, setSaveAsTagSetRole] = useState<string | null>(null)

  const nodeProgress = useGenerationStore((state) => state.nodeProgress)
  const generationSnapshot = useGenerationStore((state) => state.generationSnapshot)
  const generationSyncIssue = useGenerationStore((state) => state.generationSyncIssue)
  const filterOwnSession = useGenerationStore((state) => state.filterOwnSession)
  const generationClientId = useGenerationStore((state) => state.clientId)
  const currentNode = useGenerationStore((state) => state.currentNode)
  const generationStartTime = useGenerationStore((state) => state.generationStartTime)
  const bypassProfiles = useGenerationStore((state) => state.bypassProfiles)
  const updateBypassProfile = useGenerationStore((state) => state.updateBypassProfile)
  const fetchBypassProfiles = useGenerationStore((state) => state.fetchBypassProfiles)
  const paramSyncGroups = useGenerationStore((state) => state.paramSyncGroups)
  const toggleParamSyncGroup = useGenerationStore((state) => state.toggleParamSyncGroup)
  const errorToast = useGenerationStore((state) => state.errorToast)
  const setErrorToast = useGenerationStore((state) => state.setErrorToast)
  const promptChips = useGenerationStore((state) => state.promptChips)
  const setPromptChips = useGenerationStore((state) => state.setPromptChips)
  const roleTextModes = useGenerationStore((state) => state.roleTextModes)
  const setRoleTextMode = useGenerationStore((state) => state.setRoleTextMode)
  const vramWaitStatus = useGenerationStore((state) => state.vramWaitStatus)
  const cancelVramWait = useGenerationStore((state) => state.cancelVramWait)

  useAppLifecycleSync({ debounceMs: 0 })

  const [isInputFocused, setIsInputFocused] = useState(false)

  const isTextInput = (target: unknown): target is HTMLElement => {
    if (!target || !(target instanceof HTMLElement)) return false
    const tag = target.tagName.toLowerCase()
    if (tag === 'textarea' || target.isContentEditable) return true
    if (tag === 'input') {
      const type = (target as HTMLInputElement).type?.toLowerCase()
      return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset'].includes(type || '')
    }
    return false
  }

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    const handleFocusIn = (e: FocusEvent) => {
      if (isTextInput(e.target)) {
        setIsInputFocused(true)
      }
    }

    const handleFocusOut = (e: FocusEvent) => {
      if (!isTextInput(e.relatedTarget)) {
        setIsInputFocused(false)
      }
    }

    const handleOrientationOrResize = () => {
      const activeEl = document.activeElement
      if (!isTextInput(activeEl)) {
        setIsInputFocused(false)
      }
    }

    document.addEventListener('focusin', handleFocusIn)
    document.addEventListener('focusout', handleFocusOut)
    window.addEventListener('orientationchange', handleOrientationOrResize)
    window.addEventListener('resize', handleOrientationOrResize)
    const vv = window.visualViewport
    if (vv) {
      vv.addEventListener('resize', handleOrientationOrResize)
    }

    return () => {
      document.removeEventListener('focusin', handleFocusIn)
      document.removeEventListener('focusout', handleFocusOut)
      window.removeEventListener('orientationchange', handleOrientationOrResize)
      window.removeEventListener('resize', handleOrientationOrResize)
      if (vv) {
        vv.removeEventListener('resize', handleOrientationOrResize)
      }
    }
  }, [])

  const handleChipsChange = useCallback((role: string, chips: any) => {
    setPromptChips(role, chips)
  }, [setPromptChips])

  const [isBypassSettingsOpen, setIsBypassSettingsOpen] = useState(false)
  const [isParamSyncSettingsOpen, setIsParamSyncSettingsOpen] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)
  const [mobileSegment, setMobileSegment] = useState<'prompt' | 'parameters' | 'history'>('prompt')
  const [showCompletionNav, setShowCompletionNav] = useState(false)
  const [isImageSheetOpen, setIsImageSheetOpen] = useState(false)
  const scrollPositionRef = useRef(0)
  const mainContainerRef = useRef<HTMLDivElement>(null)
  const prevGeneratingRef = useState<{ value: boolean }>({ value: false })[0]

  const handleOpenImageSheet = useCallback(() => {
    if (mainContainerRef.current) {
      scrollPositionRef.current = mainContainerRef.current.scrollTop
    }
    setIsImageSheetOpen(true)
  }, [])

  const handleCloseImageSheet = useCallback(() => {
    setIsImageSheetOpen(false)
    if (mainContainerRef.current) {
      mainContainerRef.current.scrollTop = scrollPositionRef.current
    }
  }, [])

  const gallery = useGalleryInteraction({
    isMobile: true,
    selectedImg,
    setSelectedImg,
    multiSelect: {
      isMultiSelectMode,
      selectedIds,
      enterMultiSelectMode: () => {},
      exitMultiSelectMode,
      handleItemClick,
      toggleItem: () => {},
      selectAll,
      clearSelection,
      isSelected,
      getLongPressHandlers,
    },
    onOpenModalPreview: (_i) => {
      handleOpenImageSheet()
    },
    onPreviewSnapshot: openSnapshotRestoreModal,
  })

  useEffect(() => {
    if (selectedWorkflowId !== null && typeof fetchBypassProfiles === 'function') {
      fetchBypassProfiles(selectedWorkflowId)
    }
  }, [selectedWorkflowId, fetchBypassProfiles])

  useEffect(() => {
    if (errorToast && errorToast.persistent !== true && typeof setErrorToast === 'function') {
      const timer = setTimeout(() => {
        setErrorToast(null)
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [errorToast, setErrorToast])

  const normalSessionId = filterOwnSession ? generationClientId : null
  const normalProgress = generationSnapshot
    ? selectProgress(generationSnapshot, 'normal', normalSessionId)
    : null
  const normalJobs = generationSnapshot?.normal_group_id
    ? generationSnapshot.jobs.filter((job) => job.scope === 'normal' && job.normal_group_id === generationSnapshot.normal_group_id && (normalSessionId === null || job.session_id === normalSessionId))
    : []
  const normalRunningJob = normalJobs.find((job) => job.status === 'running')
  const normalUnfinished = normalJobs.some((job) => isActiveJobStatus(job.status))
  const unconfirmedCount = generationSnapshot ? selectUnconfirmedJobs(generationSnapshot, normalSessionId).length : 0
  const normalWait = generationSnapshot && normalUnfinished && !normalRunningJob
    ? selectWait(generationSnapshot, 'normal', normalSessionId)
    : null
  const hasRunningJobNode = Boolean(normalRunningJob?.node && Number.isFinite(normalRunningJob.node.max) && normalRunningJob.node.max > 0)
  const managedNodePercentage = hasRunningJobNode
    ? Math.min(100, Math.max(0, (normalRunningJob!.node!.value / normalRunningJob!.node!.max) * 100))
    : (nodeProgress?.percentage ?? 0)
  const managedStartTime = normalRunningJob?.started_at ? Date.parse(normalRunningJob.started_at) : NaN
  const managedElapsedTime = Number.isFinite(managedStartTime) ? Math.max(0, Math.floor((Date.now() - managedStartTime) / 1000)) : elapsedTime
  useEffect(() => {
    const startTime = Number.isFinite(managedStartTime) ? managedStartTime : generationStartTime
    if (!startTime) { setElapsedTime(0); return }
    const update = () => setElapsedTime(Math.max(0, Math.floor((Date.now() - startTime) / 1000)))
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [managedStartTime, generationStartTime])
  const isAllNormalCompleted = Boolean(
    generationSnapshot &&
    normalJobs.length > 0 &&
    !normalUnfinished &&
    normalProgress &&
    normalProgress.total > 0 &&
    normalProgress.finished === normalProgress.total
  )
  const displayProgressActive = generationSnapshot
    ? ((normalUnfinished || (isGeneratingHere && isAllNormalCompleted)) && normalWait?.kind !== 'session')
    : isGeneratingHere
  useEffect(() => {
    if (prevGeneratingRef.value && !displayProgressActive) {
      setShowCompletionNav(true)
    } else if (displayProgressActive) {
      setShowCompletionNav(false)
    }
    prevGeneratingRef.value = displayProgressActive
  }, [displayProgressActive, prevGeneratingRef])
  const displayNodeName = generationSnapshot
    ? (normalRunningJob?.node?.name || (isAllNormalCompleted ? '完了' : (normalWait ? `${normalWait.label} 待機中 (${normalWait.remaining})` : (nodeProgress?.nodeName || currentNode?.name || '準備中...'))))
    : (currentNode?.name || nodeProgress?.nodeName || '準備中...')
  const displayNodePercentage = isAllNormalCompleted
    ? 100
    : generationSnapshot
      ? (hasRunningJobNode ? managedNodePercentage : (nodeProgress?.percentage ?? 0))
      : (nodeProgress?.percentage ?? 0)
  const displayElapsedTime = generationSnapshot ? managedElapsedTime : elapsedTime
  const batchProgress = (() => {
    if (!activeBatch || activeBatch.length === 0) {
      return {
        percentage: progress ? progress.percentage : 0,
        text: 'Generating...'
      }
    }
    const n = activeBatch.length
    const finished = activeBatch.filter((j: any) => j.status === 'completed' || j.status === 'failed').length
    const hasGenerating = activeBatch.some((j: any) => j.status === 'generating')
    
    const currentFraction = (hasGenerating && progress && progress.max > 0)
      ? (progress.value / progress.max)
      : 0
      
    const rawPercentage = ((finished + currentFraction) / n) * 100
    const percentage = Math.min(100, Math.max(0, Math.round(rawPercentage)))
    
    return {
      percentage,
      text: `Generating (${finished}/${n} Complete)...`
    }
  })()

  const overallPercentage = isGeneratingHere ? batchProgress.percentage : 0
  const etaProgress = generationSnapshot
    ? (normalProgress?.fraction ?? 0) * 100
    : overallPercentage
  const etaElapsedTime = generationSnapshot ? managedElapsedTime : elapsedTime
  const etaElapsedKnown = generationSnapshot ? Boolean(normalRunningJob?.started_at) : Boolean(generationStartTime)
  const eta = (etaElapsedKnown && etaProgress > 0 && etaElapsedTime > 0)
    ? Math.round(etaElapsedTime * (100 - etaProgress) / etaProgress)
    : null
  const mobileOverallProgress = selectMobileOverallProgress(normalProgress, activeBatch, isGeneratingHere)

  const renderUploadZone = () => (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => document.getElementById('workflow-file-input')?.click()}
      className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all min-h-[300px] ${
        dragOver
          ? 'border-accent-green bg-accent-green/5 text-zinc-200'
          : 'border-[rgba(255,255,255,0.15)] hover:border-accent-green/50 hover:bg-white/5 text-zinc-450'
      }`}
    >
      <input
        id="workflow-file-input"
        type="file"
        accept=".json"
        onChange={(e) => { if (e.target.files?.[0]) handleFileSelect(e.target.files[0]) }}
        className="hidden"
      />
      <Plus size={36} className="text-zinc-500 mb-3 hover:text-accent-green transition-colors" />
      <p className="text-sm font-medium text-zinc-300 mb-1">ワークフロー JSON ファイルをドラッグ＆ドロップ</p>
      <p className="text-xs text-zinc-500">またはクリックしてファイルを選択してください (.json)</p>
    </div>
  )

  const isTemplateActive = isWorkflowTemplateActive(workflow?.prompt_template_config)
  const assignedTargetRoles = useMemo(() => {
    if (!isTemplateActive || !workflow?.prompt_template_config?.output_groups) return new Set<string>()
    return new Set(workflow.prompt_template_config.output_groups.map((g) => g.target_role).filter(Boolean))
  }, [isTemplateActive, workflow?.prompt_template_config?.output_groups])

  const displayPromptMappings: WorkflowMapping[] = useMemo(() => {
    if (!isTemplateActive) return (textMappings as WorkflowMapping[]) || []
    return ((textMappings as WorkflowMapping[]) || []).filter((m: WorkflowMapping) => !m.role || !assignedTargetRoles.has(m.role))
  }, [isTemplateActive, textMappings, assignedTargetRoles])

  const promptStageGroups = useMappingStageGroups(displayPromptMappings, mappingMasters, true)
  const promptFieldOptions = useMemo(() => {
    const roleCounts = new Map<string, number>()
    for (const m of displayPromptMappings) {
      if (m.role) {
        roleCounts.set(m.role, (roleCounts.get(m.role) ?? 0) + 1)
      }
    }
    const options: Array<{
      mapping: WorkflowMapping
      label: string
      domId: string
      isNegative: boolean
    }> = []
    for (const group of promptStageGroups) {
      for (const m of group.mappings) {
        const itemName = m.display_name?.trim()
          ? m.display_name
          : m.param_name?.trim() || m.role?.trim() || 'プロンプト'
        const label =
          group.stageKey !== 'unknown' && group.stageName
            ? `${group.stageName} / ${itemName}`
            : itemName
        const isDuplicateRole = Boolean(m.role && (roleCounts.get(m.role) ?? 0) > 1)
        const domId = isDuplicateRole
          ? `prompt-mobile-${m.role!}-${m.id}`
          : `prompt-mobile-${m.role!}`
        const isNegative = Boolean(m.role?.toLowerCase().includes('negative'))
        options.push({ mapping: m, label, domId, isNegative })
      }
    }
    return options
  }, [displayPromptMappings, promptStageGroups])

  const [activePromptMappingId, setActivePromptMappingId] = useState<number | null>(() => {
    const matched = displayPromptMappings.find((m) => m.role === activePromptTab)
    return (matched ?? displayPromptMappings[0])?.id ?? null
  })

  useEffect(() => {
    if (promptFieldOptions.length === 0) {
      setActivePromptMappingId(null)
      return
    }
    setActivePromptMappingId((prev) => {
      const currentOption = promptFieldOptions.find((o) => o.mapping.id === prev)
      if (currentOption && (!activePromptTab || currentOption.mapping.role === activePromptTab)) {
        return prev
      }
      const byRole = promptFieldOptions.find((o) => o.mapping.role === activePromptTab)
      if (byRole) {
        return byRole.mapping.id
      }
      if (currentOption) {
        return prev
      }
      return promptFieldOptions[0].mapping.id
    })
  }, [promptFieldOptions, activePromptTab])

  useEffect(() => {
    if (isTemplateActive && displayPromptMappings.length > 0) {
      if (!displayPromptMappings.some((m: WorkflowMapping) => m.role === activePromptTab)) {
        setActivePromptTab(displayPromptMappings[0]?.role || '')
      }
    }
  }, [isTemplateActive, displayPromptMappings, activePromptTab, setActivePromptTab])

  const activeSet = sets.find((s) => String(s.id) === String(activeSetId))
  const activeFieldOption = useMemo(
    () =>
      promptFieldOptions.find((o) => o.mapping.id === activePromptMappingId) ??
      promptFieldOptions.find((o) => o.mapping.role === activePromptTab) ??
      promptFieldOptions[0] ??
      null,
    [promptFieldOptions, activePromptMappingId, activePromptTab]
  )
  const activePromptTabMapping = activeFieldOption?.mapping ?? null

  const fieldTranslation = useFieldTranslation()
  const [isTranslationSheetOpen, setIsTranslationSheetOpen] = useState(false)
  const isTranslationSheetOpenRef = useRef(isTranslationSheetOpen)
  isTranslationSheetOpenRef.current = isTranslationSheetOpen
  const [translationSheetHeight, setTranslationSheetHeight] = useState<number>(() => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800
    return clampSheetHeight(Math.round(vh * 0.32), vh, 54)
  })

  const getEffectivePromptText = useCallback(
    (role: string) => {
      const chips = promptChips?.[role]
      if (chips && chips.length > 0) {
        return chipsToString(chips, isAnimaMode)
      }
      return paramValues[role] ?? ''
    },
    [promptChips, isAnimaMode, paramValues]
  )

  const handleToggleTranslationSheet = useCallback(() => {
    setIsTranslationSheetOpen((prev) => {
      const next = !prev
      if (next && activePromptTabMapping?.role) {
        void fieldTranslation.translate(getEffectivePromptText(activePromptTabMapping.role))
      }
      return next
    })
  }, [activePromptTabMapping, fieldTranslation, getEffectivePromptText])

  const handleSelectPromptField = useCallback(
    (nextMappingId: number) => {
      const selected = promptFieldOptions.find((o) => o.mapping.id === nextMappingId)
      if (!selected) return
      setActivePromptMappingId(selected.mapping.id)
      setActivePromptTab(selected.mapping.role || '')
      if (isTranslationSheetOpenRef.current && selected.mapping.role) {
        void fieldTranslation.translate(getEffectivePromptText(selected.mapping.role))
      }
    },
    [promptFieldOptions, setActivePromptTab, fieldTranslation, getEffectivePromptText]
  )

  return (
    <div
      ref={mainContainerRef}
      className="flex flex-col h-[100dvh] overflow-y-auto overscroll-contain overscroll-y-contain scroll-pb-[calc(54px+env(safe-area-inset-bottom)+72px)] pb-[calc(54px+env(safe-area-inset-bottom)+72px)] bg-surface relative w-full"
      style={{
        overscrollBehaviorY: 'contain',
        ...(isTranslationSheetOpen
          ? {
              paddingBottom: `calc(54px + env(safe-area-inset-bottom) + ${translationSheetHeight}px + 16px)`,
              scrollPaddingBottom: `calc(54px + env(safe-area-inset-bottom) + ${translationSheetHeight}px + 16px)`,
            }
          : {}),
      }}
      onFocus={(e) => {
        if (isTextInput(e.target)) {
          setIsInputFocused(true)
        }
      }}
      onBlur={(e) => {
        if (!isTextInput(e.relatedTarget)) {
          setIsInputFocused(false)
        }
      }}
    >
      {/* PageHeader (Tier 1: Title + status + VRAM pill + Kebab menu, Tier 2: actions) */}
      <PageHeader
        title="Generate"
        icon={Zap}
        actions={
          <div className="flex items-center gap-2 w-full">
            <select
              id="workflow-select-mobile"
              value={selectedWorkflowId ?? ''}
              onChange={(e) => setSelectedWorkflowId(Number(e.target.value) || null)}
              className="flex-1 text-xs bg-surface border border-[rgba(255,255,255,0.08)] rounded-md px-2 py-1.5 text-zinc-300 focus:outline-none focus:border-accent-green/50 truncate min-w-[140px]"
            >
              <option value="">新しいワークフローを追加 (Upload New...)</option>
              {workflows?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
            <WorkflowActionsMenu
              workflowId={selectedWorkflowId}
              workflow={workflow}
              baseModels={baseModels}
              onSaveDefaults={handleSaveDefaultParams}
              isSavePending={saveDefaultParamsMutation.isPending}
              onResetDefaults={handleResetDefaultParams}
              onUpdateBaseModel={(baseModelId) => {
                if (selectedWorkflowId) {
                  updateWorkflowBaseModelMutation?.mutate({ id: selectedWorkflowId, target_base_model_id: baseModelId })
                }
              }}
              onRenameWorkflow={() => setWorkflowManageMode?.('rename')}
              onDuplicateWorkflow={() => setWorkflowManageMode?.('copy')}
              onRescanNodes={() => setRescanOpen?.(true)}
            />
            {selectedWorkflowId && (
              <label className="flex items-center gap-1 text-[10px] text-zinc-400 cursor-pointer select-none bg-surface border border-[rgba(255,255,255,0.08)] rounded-md px-2 py-1.5 hover:bg-surface-2 transition-colors shrink-0">
                <input
                  id="anima-mode-toggle-mobile"
                  type="checkbox"
                  checked={isAnimaMode}
                  onChange={(e) => setIsAnimaMode(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#7C6FDD] rounded border-zinc-800"
                />
                <span>Anima特化</span>
              </label>
            )}
          </div>
        }
      />

      {/* Compact progress stays visible below the scrolling header. */}
      <div
        data-testid="mobile-sticky-status-header"
        data-test-progress-line="true"
        className="sticky top-0 z-40 h-6 min-h-6 bg-surface-2/95 backdrop-blur border-b border-white/5 px-3 flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-300"
      >
        <span className="truncate flex-1 min-w-0" data-testid="mobile-progress-line">
          {displayProgressActive ? displayNodeName : vramWaitStatus?.isWaiting ? 'VRAM解放待ち' : (generationSnapshot ? Boolean(normalWait?.kind === 'session') : isOtherSessionGenerating) ? '他セッションで生成中' : '待機中'}
        </span>
        {displayProgressActive && mobileOverallProgress && (
          <span data-testid="mobile-overall-progress-text" className="shrink-0 font-semibold text-accent-green ux-numeric">
            {mobileOverallProgress.label}
          </span>
        )}
        {showCompletionNav && (
          <button
            type="button"
            data-testid="mobile-completion-nav-btn"
            onClick={() => {
              setMobileSegment('history')
              setShowCompletionNav(false)
            }}
            className="shrink-0 text-accent-green hover:underline font-sans text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            生成完了: 最新画像を表示
          </button>
        )}
        <span className="shrink-0 ux-numeric">{displayProgressActive ? `${Math.round(displayNodePercentage)}%` : '—'}</span>
        <span className="shrink-0 ux-numeric">ETA {displayProgressActive ? (eta === null ? '未取得' : `${eta}秒`) : '未取得'}</span>
        {displayProgressActive && (
          <span
            data-testid="mobile-running-job-progress-bar"
            role="progressbar"
            aria-label="実行中ジョブ進捗"
            aria-valuenow={Math.round(displayNodePercentage)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="absolute bottom-0 left-0 h-0.5 bg-accent-green transition-all duration-200"
            style={{ width: `${displayNodePercentage}%` }}
          />
        )}
      </div>

      {/* Progress Line */}
      <div data-testid="mobile-progress-section" className="w-full bg-surface-2 border-b border-[rgba(255,255,255,0.06)] px-3 py-2.5 flex flex-col gap-2">
        {generationSyncIssue && <div role="status" className="text-[10px] text-amber-300">生成状態を同期できません: {generationSyncIssue.message}</div>}
        {vramWaitStatus?.isWaiting ? (
          <div className="flex items-center justify-between text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span data-radius-exempt className="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse shrink-0" />
              <span className="font-semibold text-yellow-300 truncate">VRAM解放待ち</span>
              <span className="text-zinc-600">|</span>
              <span className="text-zinc-400 truncate ux-numeric">
                空き: {vramWaitStatus.freeGb !== null && vramWaitStatus.freeGb !== undefined ? vramWaitStatus.freeGb.toFixed(1) : '--'}GB / 必要: {vramWaitStatus.requiredGb.toFixed(1)}GB ({vramWaitStatus.waitDurationSec}秒)
              </span>
            </div>
            <button
              type="button"
              onClick={() => cancelVramWait?.()}
              className="px-2 py-0.5 text-[9px] font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded transition-colors flex-shrink-0"
            >
              キャンセル
            </button>
          </div>
        ) : displayProgressActive ? (
          <div className="flex items-center justify-between text-[10px] text-zinc-400 font-medium">
            <div className="flex items-center gap-2">
              <Loader2 size={10} className="animate-spin text-accent-green flex-shrink-0" />
              <span className="ux-numeric">経過: {displayElapsedTime}秒</span>
              {eta !== null && (
                <>
                  <span className="text-zinc-700">|</span>
                  <span className="ux-numeric">残り約: {eta}秒</span>
                </>
              )}
            </div>
            <span
              onClick={() => setIsJobModalOpen(true)}
              className="text-zinc-300 cursor-pointer hover:text-white transition-colors font-semibold"
            >
              Queue: {totalQueueCount}
            </span>
          </div>
        ) : (generationSnapshot ? Boolean(normalWait?.kind === 'session') : isOtherSessionGenerating) ? (
          <>
            {/* ステータスバッジ & 進捗 */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <span data-radius-exempt className="w-1.5 h-1.5 shrink-0 rounded-full bg-amber-400 animate-pulse" />
                  <span className="text-amber-300 font-semibold">他セッションで生成中{normalWait?.kind === 'session' ? ` (${normalWait.remaining})` : '...'}</span>
                </span>
                <span>{Math.round(displayNodePercentage)}%</span>
              </div>
              <div className="h-1 bg-surface-2 rounded-full overflow-hidden w-full border border-white/5">
                <div className="h-full bg-amber-500 progress-shimmer transition-all duration-200" style={{ width: `${displayNodePercentage}%` }} />
              </div>
            </div>

            {/* 実行中ノード */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400 font-medium">
                <span>実行中: {displayNodeName}</span>
              </div>
            </div>

            {/* 時間情報・Queue情報 */}
            <div className="flex items-center justify-between text-[10px] text-zinc-400 font-medium pt-0.5">
              <div className="flex items-center gap-2">
                <Loader2 size={10} className="animate-spin text-amber-400 flex-shrink-0" />
                <span className="ux-numeric">経過: {displayElapsedTime}秒</span>
              </div>
              <span 
                onClick={() => setIsJobModalOpen(true)}
                className="text-amber-300 cursor-pointer hover:text-white transition-colors font-semibold"
              >
                Queue: {allQueueCount} (他セッション)
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <div data-radius-exempt className="w-1.5 h-1.5 rounded-full bg-accent-green shrink-0" />
              <span className="truncate">Ready</span>
              <span className="text-zinc-600">|</span>
              <span
                onClick={() => setIsJobModalOpen(true)}
                className="font-semibold text-zinc-300 cursor-pointer hover:text-white transition-colors"
              >
                Queue: {totalQueueCount}
              </span>
            </div>
          </div>
        )}
      </div>

      <div role="group" aria-label="表示セクション" className="grid grid-cols-3 gap-2 border-b border-[rgba(255,255,255,0.06)] bg-surface-2 px-3 py-1.5">
        {([
          ['prompt', 'プロンプト'],
          ['parameters', 'パラメータ'],
          ['history', '履歴'],
        ] as const).map(([segment, label]) => (
          <button key={segment} type="button" data-tap-target-exempt aria-pressed={mobileSegment === segment}
            aria-controls={`mobile-${segment}-panel`} onClick={() => setMobileSegment(segment)}
            className={`relative h-8 touch-manipulation before:absolute before:content-[''] before:inset-x-0 before:-inset-y-[7px] rounded-lg border px-2 text-sm font-medium transition-colors ${mobileSegment === segment ? 'border-accent-green bg-accent-green/10 text-accent-green' : 'border-[rgba(255,255,255,0.08)] text-zinc-400 hover:text-zinc-200'}`}>
            {label}
          </button>
        ))}
      </div>

      <section id="mobile-history-panel" data-testid="mobile-history-panel" aria-label="履歴"
        hidden={mobileSegment !== 'history'} style={{ display: mobileSegment === 'history' ? undefined : 'none' }}>
        {/* Keep the gallery mounted while switching segments so its selection survives. */}
        <GenerationGallerySection state={state} gallery={gallery} isMobile={true} />
      </section>

      <section id="mobile-prompt-panel" data-testid="mobile-prompt-panel" aria-label="プロンプト"
        hidden={mobileSegment !== 'prompt'} style={{ display: mobileSegment === 'prompt' ? undefined : 'none' }}>

      {/* Multi-Set Tab Bar (Mobile) */}
      {selectedWorkflowId && (
        <div className="flex flex-col border-b border-[rgba(255,255,255,0.06)] bg-surface-2/40 px-3 py-1.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Profiles</span>
            <div className="flex items-center gap-3">
              {activeSet && (
                <div className="flex items-center gap-4 bg-surface-2 border border-[rgba(255,255,255,0.06)] rounded-lg p-0.5">
                  <button
                    type="button"
                    id="undo-btn-mobile"
                    data-tap-target-exempt
                    onClick={() => undo?.(activeSet.id)}
                    disabled={!canUndo}
                    title="Undo"
                    aria-label="Undo"
                    className="relative inline-flex h-7 w-7 touch-manipulation before:absolute before:content-[''] before:-inset-2 items-center justify-center rounded text-zinc-400 hover:text-white hover:bg-white/5 transition-all disabled:opacity-30 disabled:pointer-events-none text-xs font-bold"
                  >
                    <Undo2 size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    id="redo-btn-mobile"
                    data-tap-target-exempt
                    onClick={() => redo?.(activeSet.id)}
                    disabled={!canRedo}
                    title="Redo"
                    aria-label="Redo"
                    className="relative inline-flex h-7 w-7 touch-manipulation before:absolute before:content-[''] before:-inset-2 items-center justify-center rounded text-zinc-400 hover:text-white hover:bg-white/5 transition-all disabled:opacity-30 disabled:pointer-events-none text-xs font-bold"
                  >
                    <Redo2 size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              <button
                type="button"
                id="manage-presets-btn-mobile"
                data-tap-target-exempt
                onClick={() => setIsPresetManagerOpen(true)}
                aria-label="管理"
                className="relative inline-flex h-7 px-2.5 touch-manipulation before:absolute before:content-[''] before:inset-x-0 before:-inset-y-[9px] items-center gap-1 rounded text-[10px] border border-[rgba(255,255,255,0.08)] text-zinc-350 hover:bg-white/5 font-semibold transition-all"
              >
                <Library size={14} aria-hidden="true" />
                管理
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 overflow-x-auto py-2 scrollbar-none flex-1">
              {sets.filter((s) => (openPresetIds || []).map(String).includes(String(s.id))).map((s) => (
                <PresetTabItem key={s.id} id={s.id} name={s.name} checked={s.checked} isActive={String(s.id) === String(activeSetId)} onSelect={() => handleSelectPresetTab(s.id)} onToggleCheck={() => toggleSetChecked(s.id)} pending={isPresetTabsClosing} onOpenMenu={(anchor, fromLongPress) => { setMenuRestore(anchor); setMenu({ id: s.id, name: s.name, anchor, ignoreReleaseClick: !!fromLongPress }) }} />
              ))}
            </div>
            <button type="button" id="add-set-btn-mobile" data-tap-target-exempt onClick={() => {
              const allNames = presets?.map((p) => p.name) || []
              setNewSetName(generateNextProfileName('Set', allNames))
              setCopySourceId('default')
              setShowCopyModal(true)
            }}
              className="relative flex items-center justify-center h-7 w-7 touch-manipulation before:absolute before:content-[''] before:-inset-[9px] rounded-lg bg-surface-2 border border-[rgba(255,255,255,0.06)] text-zinc-300 hover:text-accent-green hover:border-accent-green/30 transition-all flex-shrink-0">
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}
      <PresetTabCloseMenu triggerId={menu?.id ?? ''} triggerName={menu?.name ?? ''} anchor={menu?.anchor ?? null} counts={menuCounts} pending={isPresetTabsClosing} isOpen={!!menu} onClose={() => setMenu(null)} onCloseSingle={closeSingleFromMenu} onAction={closeTabsFromMenu} restoreFocus={menuRestore} ignoreOpenReleaseClick={menu?.ignoreReleaseClick ?? false} />

      {/* Prompt Template Split Editor (Mobile) */}
      {isTemplateActive && workflow?.prompt_template_config?.template_snapshot && (
        <div className="p-3 border-b border-[rgba(255,255,255,0.06)] bg-surface-2/10">
          <PromptTemplateSplitEditor
            config={workflow.prompt_template_config}
            structure={workflow.prompt_template_config.template_snapshot}
            paramValues={paramValues}
            setParamValues={setParamValues}
            loras={loras}
            tagSets={tagSets}
            activeBaseModelId={workflow?.target_base_model_id}
            addAppliedAsset={addAppliedAsset}
            onOpenSaveAsTagSet={setSaveAsTagSetRole}
          />
        </div>
      )}

      {displayPromptMappings.length === 0 && !selectedWorkflowId && <div className="px-3 py-4">{renderUploadZone()}</div>}

      {/* Active Prompt Field Dropdown & Mounted Editors (Mobile) */}
      {promptFieldOptions.length > 0 && activePromptTabMapping && (
        <div className="px-3 py-2.5 space-y-2 border-b border-[rgba(255,255,255,0.06)] bg-surface-2/10">
          <div className="flex items-center justify-between gap-2">
            <select
              id="mobile-prompt-field-select"
              data-testid="mobile-prompt-field-select"
              aria-label="プロンプト欄を選択"
              value={String(activePromptTabMapping.id)}
              onChange={(e) => handleSelectPromptField(Number(e.target.value))}
              className="min-h-[44px] min-w-0 max-w-[200px] touch-manipulation truncate rounded-lg bg-surface-2 border border-[rgba(255,255,255,0.08)] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-accent-green/50"
            >
              {promptFieldOptions.map((opt) => (
                <option key={opt.mapping.id} value={String(opt.mapping.id)}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="relative flex items-center gap-3">
              <PromptSectionClipboardMenu
                role={activePromptTabMapping.role!}
                currentValue={paramValues[activePromptTabMapping.role!] ?? ''}
                onChangeValue={(val) => setParamValues({ ...paramValues, [activePromptTabMapping.role!]: val })}
                onOpenSaveAsTagSet={() => setSaveAsTagSetRole(activePromptTabMapping.role!)}
              />
              <button
                type="button"
                data-testid="mobile-translation-toggle-btn"
                data-tap-target-exempt
                aria-expanded={isTranslationSheetOpen}
                onClick={handleToggleTranslationSheet}
                className={`relative h-7 min-w-[38px] px-2 touch-manipulation before:absolute before:content-[''] before:-inset-y-[9px] before:-inset-x-1 flex items-center justify-center gap-1 text-[10px] border rounded transition-all ${
                  isTranslationSheetOpen
                    ? 'border-[#7C6FDD] bg-[#7C6FDD]/15 text-[#7C6FDD]'
                    : 'bg-surface-2 border-[rgba(255,255,255,0.06)] text-zinc-400 hover:text-[#7C6FDD] hover:border-[#7C6FDD]/40'
                }`}
              >
                <span>翻訳</span>
              </button>
              <button
                type="button"
                id={`add-asset-btn-mobile-${activePromptTabMapping.role!}`}
                data-tap-target-exempt
                onClick={() => setOpenAddAssetRole(openAddAssetRole === activePromptTabMapping.role ? null : activePromptTabMapping.role!)}
                className="relative h-7 px-2 touch-manipulation before:absolute before:content-[''] before:-inset-y-[9px] before:inset-x-0 flex items-center gap-1 text-[10px] bg-surface-2 border border-[rgba(255,255,255,0.06)] rounded text-zinc-400 hover:text-accent-green hover:border-accent-green/30 transition-all"
              >
                <Plus size={10} />Add Asset
              </button>
              {openAddAssetRole === activePromptTabMapping.role && (
                <AddAssetModal
                  role={activePromptTabMapping.role!}
                  loras={loras}
                  tagSets={tagSets}
                  onClose={() => setOpenAddAssetRole(null)}
                  addAppliedAsset={addAppliedAsset}
                  setRoleCollapsed={setRoleCollapsed}
                  activeBaseModelId={workflow?.target_base_model_id}
                />
              )}
            </div>
          </div>
          {promptFieldOptions.map((opt) => {
            const m = opt.mapping
            const isActive = m.id === activePromptTabMapping.id
            return (
              <div
                key={m.id}
                hidden={!isActive}
                style={{ display: isActive ? undefined : 'none' }}
                className="space-y-2"
              >
                <TagChipEditor
                  key={`${activeSetId}-${m.id}`}
                  id={opt.domId}
                  value={paramValues[m.role!] ?? ''}
                  chips={promptChips?.[m.role!]}
                  onChipsChange={(chips) => handleChipsChange(m.role!, chips)}
                  onChange={(val) => setParamValues({ ...paramValues, [m.role!]: val })}
                  onCommit={(effectiveText) => {
                    if (isActive && isTranslationSheetOpenRef.current) {
                      void fieldTranslation.translate(effectiveText)
                    }
                  }}
                  placeholder={`Enter ${m.display_name || m.role}…`}
                  variant={opt.isNegative ? 'negative' : 'positive'}
                  defaultTextMode={roleTextModes?.[m.role!] ?? false}
                  isAnimaMode={isAnimaMode}
                  onTextModeToggle={(isText) => {
                    setRoleCollapsed(m.role!, false)
                    setRoleTextMode?.(m.role!, isText)
                  }}
                />
                <AppliedAssetChips
                  role={m.role!}
                  appliedAssets={appliedAssets}
                  toggleAppliedAsset={toggleAppliedAsset}
                  removeAppliedAsset={removeAppliedAsset}
                />
              </div>
            )
          })}
        </div>
      )}

      </section>

      {/* Mobile Settings & Parameters */}
      <section id="mobile-parameters-panel" data-testid="mobile-parameters-panel" aria-label="パラメータ"
        hidden={mobileSegment !== 'parameters'} style={{ display: mobileSegment === 'parameters' ? undefined : 'none' }}>
      <div className="px-3 py-2.5 space-y-2.5">
        <AuditPanel
          auditOpen={auditOpen}
          setAuditOpen={setAuditOpen}
          auditStatus={auditStatus}
          auditResult={auditResult}
          auditTypes={auditTypes}
          setAuditTypes={setAuditTypes as any}
          auditIntent={auditIntent}
          setAuditIntent={setAuditIntent}
          runAudit={() => runAudit.mutate()}
        />
        <MappingErrorPanel
          selectedWorkflowId={selectedWorkflowId}
          invalidMappings={invalidMappings}
          selectedMasters={selectedMasters}
          setSelectedMasters={setSelectedMasters}
          mappingMasters={mappingMasters}
          handleUpdateMapping={handleUpdateMapping}
          isUpdatingMapping={updateWorkflowMutation.isPending}
        />
        <ParamPanel
          mobile
          stageGrouping={true}
          workflowId={selectedWorkflowId}
          paramMappings={paramMappings}
          paramValues={paramValues}
          setParamValues={setParamValues}
          loras={loras}
          paramTypeMasters={paramTypeMasters}
          batchSize={batchSize}
          setBatchSize={setBatchSize}
          seedMode={seedMode}
          setSeedMode={setSeedMode}
          seed={seed}
          setSeed={setSeed}
          comfyObjectInfo={comfyObjectInfo}
          bypassProfiles={bypassProfiles}
          onToggleBypass={(profileId, isEnabled) => updateBypassProfile(profileId, { is_enabled: isEnabled })}
          onOpenBypassSettings={() => setIsBypassSettingsOpen(true)}
          paramSyncGroups={paramSyncGroups}
          onToggleParamSync={(groupId, isEnabled) => toggleParamSyncGroup(groupId, isEnabled)}
          onOpenParamSyncSettings={() => setIsParamSyncSettingsOpen(true)}
        />
      </div>
      </section>

      {/* Mobile Action Bar */}
      {vramWaitStatus?.isWaiting && (
        <div
          data-testid="mobile-vram-wait-banner"
          className="fixed bottom-[136px] left-0 right-0 z-[var(--z-mobile-action-bar,40)] mx-3 px-3.5 py-2.5 rounded-xl bg-yellow-500/15 border border-yellow-500/30 backdrop-blur-md flex items-center justify-between shadow-lg"
        >
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <AlertTriangle size={16} className="text-yellow-400 animate-pulse flex-shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-yellow-300 truncate">
                {vramWaitStatus.reason === 'unattributed' ? 'VRAM解放待ち（占有元未確認）' : 'VRAM解放待ち（待機中）'}
              </span>
              <span className="text-[10px] text-zinc-400 truncate ux-numeric">
                空き: {vramWaitStatus.freeGb !== null && vramWaitStatus.freeGb !== undefined ? vramWaitStatus.freeGb.toFixed(1) : '--'} GB / 必要: {vramWaitStatus.requiredGb.toFixed(1)} GB ({vramWaitStatus.waitDurationSec}s)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => cancelVramWait?.()}
            className="px-2.5 py-1 text-xs font-semibold text-yellow-200 hover:text-white bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-500/40 rounded-lg transition-colors flex-shrink-0"
          >
            待機キャンセル
          </button>
        </div>
      )}
      <div
        data-testid="mobile-action-bar"
        className={`fixed bottom-[calc(54px+env(safe-area-inset-bottom)+env(keyboard-inset-height,0px))] left-0 right-0 z-[var(--z-mobile-action-bar,40)] pointer-events-auto bg-surface border-t border-[rgba(255,255,255,0.06)] px-3 py-2.5 items-center gap-2 ${
          isInputFocused ? 'hidden pointer-events-none' : 'flex'
        }`}
        style={{ maxHeight: '40vh' }}
      >
        <button id="generate-btn-mobile" onClick={handleGenerateSets} disabled={!selectedWorkflowId || !isConnected || !workflow}
          className="flex-1 min-h-[44px] flex items-center justify-center gap-2 py-2 rounded-xl bg-accent-green text-background font-bold text-sm hover:brightness-110 disabled:opacity-50 transition-all active:scale-95">
          <Zap size={16} />{isGenerating ? 'Generate Batch (キュー追加)' : 'Generate Batch'}
        </button>
        <button id="save-snapshot-btn-mobile" onClick={() => setIsSaveModalOpen(true)} disabled={isMultiSelectMode ? selectedIds.size === 0 : !selectedImg}
          aria-label="Snapshot保存"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[rgba(255,255,255,0.1)] text-zinc-300 text-sm font-medium hover:bg-white/5 disabled:opacity-40 transition-all">
          <Camera size={15} />
        </button>
        <button id="queue-management-btn-mobile" type="button" onClick={() => setIsJobModalOpen(true)}
          aria-label={`キュー管理: ${(generationSnapshot ? Boolean(normalWait?.kind === 'session') : isOtherSessionGenerating) ? allQueueCount : totalQueueCount}件` + (unconfirmedCount > 0 ? ` / 状態未確認 ${unconfirmedCount}件` : '')}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center px-2 py-2 rounded-xl border border-[rgba(255,255,255,0.1)] text-zinc-300 text-xs font-medium hover:bg-white/5 transition-all">
          <span className="flex flex-col items-center leading-tight">
            <span>Queue {(generationSnapshot ? Boolean(normalWait?.kind === 'session') : isOtherSessionGenerating) ? allQueueCount : totalQueueCount}</span>
            {unconfirmedCount > 0 && <span data-testid="unconfirmed-count-chip" className="whitespace-nowrap text-[11px] font-semibold text-amber-300">状態未確認 {unconfirmedCount}</span>}
          </span>
        </button>
      </div>

      {/* Tag Suggest Accessory Bar */}
      {isInputFocused && (
        <div
          data-testid="mobile-tag-suggest-bar"
          aria-label="タグサジェストバー"
          className="fixed bottom-[calc(env(keyboard-inset-height,0px))] left-0 right-0 z-50 bg-surface/95 backdrop-blur-md border-t border-[rgba(255,255,255,0.1)] px-3 py-2 flex items-center gap-2 overflow-x-auto shadow-lg"
        >
          <span className="text-[10px] text-zinc-400 font-medium shrink-0">Tags:</span>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {['masterpiece', 'best quality', '1girl', 'solo', 'detailed'].map((tag) => (
              <button
                key={tag}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                }}
                onClick={() => {
                  if (activePromptTab && activePromptTabMapping) {
                    const currentVal = paramValues[activePromptTabMapping.role!] ?? ''
                    const newVal = currentVal ? `${currentVal}, ${tag}` : tag
                    setParamValues({ ...paramValues, [activePromptTabMapping.role!]: newVal })
                  }
                }}
                className="text-xs px-2.5 py-1 rounded-full bg-surface-2 border border-white/10 text-zinc-200 hover:text-accent-green hover:border-accent-green/40 whitespace-nowrap min-h-[32px] flex items-center"
              >
                +{tag}
              </button>
            ))}
          </div>
        </div>
      )}

      <GenerateModalsOverlay
        state={state}
        showCopyModal={showCopyModal}
        setShowCopyModal={setShowCopyModal}
        newSetName={newSetName}
        setNewSetName={setNewSetName}
        copySourceId={copySourceId}
        setCopySourceId={setCopySourceId}
        isBypassSettingsOpen={isBypassSettingsOpen}
        setIsBypassSettingsOpen={setIsBypassSettingsOpen}
        isParamSyncSettingsOpen={isParamSyncSettingsOpen}
        setIsParamSyncSettingsOpen={setIsParamSyncSettingsOpen}
        saveAsTagSetRole={saveAsTagSetRole}
        setSaveAsTagSetRole={setSaveAsTagSetRole}
        errorToast={errorToast}
        setErrorToast={setErrorToast}
      />

      <MobileTranslationSheet
        isOpen={isTranslationSheetOpen}
        fieldLabel={activeFieldOption?.label ?? 'プロンプト'}
        status={fieldTranslation.status}
        translatedText={fieldTranslation.translatedText}
        errorMessage={fieldTranslation.errorMessage}
        isLoading={fieldTranslation.isLoading}
        height={translationSheetHeight}
        onHeightChange={setTranslationSheetHeight}
        onRetry={() => {
          void fieldTranslation.retry()
        }}
        onClose={() => setIsTranslationSheetOpen(false)}
      />

      <MobileImageSheet
        isOpen={isImageSheetOpen}
        onClose={handleCloseImageSheet}
        image={selectedImg}
        images={sortedDisplayImages}
        onSelectImage={setSelectedImg}
        onSaveSnapshot={(_img) => setIsSaveModalOpen(true)}
      />
    </div>
  )
}
