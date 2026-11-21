import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import { tagChipCollisionDetection, resetCollisionHistory } from './tagChipCollisionDetection';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  arrayMove,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable';
import { parseToChips, chipsToString, TagChip as TagChipType } from './useChipParser';
import { useChipHistory } from './useChipHistory';
import { generateChipId } from './idGenerator';
import { TagChip } from './TagChip';
import { TagInput } from './TagInput';
import { FileText, LayoutGrid } from 'lucide-react';
import './tagChipEditor.css';

export interface TagChipEditorFocusInfo {
  focused: boolean;
  containerEl: HTMLElement | null;
  activeEl: HTMLElement | null;
  expandedChipEl: HTMLElement | null;
}

export interface TagChipEditorProps {
  id?: string;
  value?: string;
  onChange?: (val: string) => void;
  chips?: TagChipType[];
  onChipsChange?: (chips: TagChipType[]) => void;
  placeholder?: string;
  variant?: string;
  defaultTextMode?: boolean;
  isAnimaMode?: boolean;
  onTextModeToggle?: (isTextMode: boolean) => void;
  toolbarStart?: React.ReactNode;
  showModeStatus?: boolean;
  onCommit?: (effectiveText: string) => void;
  onEditorFocusChange?: (info: TagChipEditorFocusInfo) => void;
  textCommitDebounceMs?: number; // default: 600
}

export const TagChipEditor: React.FC<TagChipEditorProps> = ({
  id,
  value = '',
  onChange,
  chips: chipsProp,
  onChipsChange,
  placeholder = 'Add tag...',
  defaultTextMode = false,
  isAnimaMode = false,
  onTextModeToggle,
  toolbarStart,
  showModeStatus = true,
  onCommit,
  onEditorFocusChange,
  textCommitDebounceMs = 600,
}) => {
  const initialChips = useMemo(() => {
    return chipsProp && chipsProp.length > 0 ? chipsProp : parseToChips(value, isAnimaMode);
  }, []);
  const { state, setChips, undo, redo, canUndo, canRedo } = useChipHistory(initialChips);
  const [isTextMode, setIsTextMode] = useState(defaultTextMode);
  const [textValue, setTextValue] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [expandedChipId, setExpandedChipId] = useState<string | null>(null);

  const isExternalUpdateRef = useRef(false);
  const isInitialMountRef = useRef(true);
  const userEditedRef = useRef(false);
  const pendingChipCommitRef = useRef(false);
  const prevChipsString = useRef(value);
  const prevValuePropRef = useRef(value);
  const prevChipsProp = useRef(chipsProp);
  const lastCommittedTextRef = useRef<string>(chipsToString(initialChips, isAnimaMode));
  const textCommitTimerRef = useRef<number | null>(null);

  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const isTextModeRef = useRef(isTextMode);
  isTextModeRef.current = isTextMode;
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;
  const onEditorFocusChangeRef = useRef(onEditorFocusChange);
  onEditorFocusChangeRef.current = onEditorFocusChange;
  const lastFocusInfoRef = useRef<{
    focused: boolean;
    activeEl: HTMLElement | null;
    expandedChipEl: HTMLElement | null;
  }>({
    focused: false,
    activeEl: null,
    expandedChipEl: null,
  });
  const prevExpandedChipIdRef = useRef<string | null>(null);

  const clearTextCommitTimer = useCallback(() => {
    if (textCommitTimerRef.current !== null) {
      window.clearTimeout(textCommitTimerRef.current);
      textCommitTimerRef.current = null;
    }
  }, []);

  const emitCommit = useCallback((effectiveText: string) => {
    if (effectiveText === lastCommittedTextRef.current) return;
    lastCommittedTextRef.current = effectiveText;
    onCommitRef.current?.(effectiveText);
  }, []);

  const notifyFocusChange = useCallback(
    (focused: boolean, activeEl: HTMLElement | null, expandedChipEl: HTMLElement | null) => {
      const prev = lastFocusInfoRef.current;
      if (
        prev.focused === focused &&
        prev.activeEl === activeEl &&
        prev.expandedChipEl === expandedChipEl
      ) {
        return;
      }
      lastFocusInfoRef.current = { focused, activeEl, expandedChipEl };
      onEditorFocusChangeRef.current?.({
        focused,
        containerEl: editorContainerRef.current,
        activeEl,
        expandedChipEl,
      });
    },
    []
  );

  useEffect(() => {
    return () => clearTextCommitTimer();
  }, [clearTextCommitTimer]);

  // `@dnd-kit` センサーの設定
  // 入力エリアなどの干渉を防ぐため、ドラッグ判定の最小距離(8px)を設定
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // 外部からの同期
  useEffect(() => {
    const valuePropChanged = value !== prevValuePropRef.current;
    prevValuePropRef.current = value;

    if (chipsProp !== undefined) {
      if (chipsProp !== prevChipsProp.current) {
        prevChipsProp.current = chipsProp;
        clearTextCommitTimer();
        if (chipsProp.length === 0 && value && value.trim() !== '') {
          // 下り同期の自己修復: chipsProp が空でも value が非空なら parseToChips(value) で復元
          isExternalUpdateRef.current = true;
          const newChips = parseToChips(value, isAnimaMode);
          setChips(newChips, false);
          prevChipsString.current = value;
          lastCommittedTextRef.current = chipsToString(newChips, isAnimaMode);
          if (isTextModeRef.current) {
            setTextValue(value);
          }
        } else {
          isExternalUpdateRef.current = true;
          setChips(chipsProp, false);
          const effective = chipsToString(chipsProp, isAnimaMode);
          lastCommittedTextRef.current = effective;
          if (isTextModeRef.current) {
            if (value !== undefined && value !== prevChipsString.current) {
              setTextValue(value);
              prevChipsString.current = value;
            }
          } else {
            prevChipsString.current = effective;
          }
        }
      } else if (
        value &&
        value !== prevChipsString.current &&
        value !== chipsToString(state, isAnimaMode)
      ) {
        // chipsProp の参照変化はないが、value (文字列) が外部から変更された場合 (セクションコピペ等)
        clearTextCommitTimer();
        isExternalUpdateRef.current = true;
        const newChips = parseToChips(value, isAnimaMode);
        setChips(newChips, false);
        prevChipsString.current = value;
        lastCommittedTextRef.current = chipsToString(newChips, isAnimaMode);
        if (isTextModeRef.current) {
          setTextValue(value);
        }
      }
    } else {
      if (valuePropChanged && value !== prevChipsString.current) {
        clearTextCommitTimer();
        isExternalUpdateRef.current = true;
        const newChips = parseToChips(value, isAnimaMode);
        setChips(newChips, false);
        prevChipsString.current = value;
        lastCommittedTextRef.current = chipsToString(newChips, isAnimaMode);
        if (isTextModeRef.current) {
          setTextValue(value);
        }
      }
    }
  }, [chipsProp, value, setChips, isAnimaMode, isTextMode, clearTextCommitTimer]);

  // 外部から defaultTextMode プロップスが更新されたら同期する
  useEffect(() => {
    setIsTextMode(defaultTextMode);
    if (defaultTextMode) {
      setTextValue(chipsProp ? chipsToString(chipsProp, isAnimaMode) : value);
    }
  }, [defaultTextMode]);

  // 展開中チップが削除・外部置換で消えた場合はクリアし、フォーカス解放を通知
  useEffect(() => {
    if (expandedChipId !== null && !state.some((chip) => chip.id === expandedChipId)) {
      setExpandedChipId(null);
    }
  }, [state, expandedChipId]);

  useEffect(() => {
    const prevId = prevExpandedChipIdRef.current;
    prevExpandedChipIdRef.current = expandedChipId;
    if (prevId !== null && expandedChipId === null) {
      const activeEl = (document.activeElement as HTMLElement | null) ?? null;
      const inside = Boolean(activeEl && editorContainerRef.current?.contains(activeEl));
      if (!inside) {
        notifyFocusChange(false, activeEl, null);
      }
    }
  }, [expandedChipId, notifyFocusChange]);

  // 内部のチップステートが変わったら外部へ通知
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    if (isExternalUpdateRef.current) {
      isExternalUpdateRef.current = false;
      return;
    }
    if (!userEditedRef.current) {
      return;
    }
    userEditedRef.current = false;
    const shouldCommit = pendingChipCommitRef.current;
    pendingChipCommitRef.current = false;

    onChipsChange?.(state);
    const newStr = chipsToString(state, isAnimaMode);
    if (newStr !== value) {
      prevChipsString.current = newStr;
      onChange?.(newStr);
    }
    if (shouldCommit) {
      emitCommit(newStr);
    }
  }, [state, onChipsChange, onChange, value, isAnimaMode, emitCommit]);

  // イベントリスナー用に最新の state を保持
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 外部カスタムイベントハンドリング
  useEffect(() => {
    const handleDisableTag = (e: Event) => {
      const customEvent = e as CustomEvent<{ tag: string }>;
      const tagToDisable = customEvent.detail?.tag;
      if (!tagToDisable) return;

      const current = stateRef.current;
      const next = current.map((chip) =>
        chip.text.toLowerCase() === tagToDisable.toLowerCase()
          ? { ...chip, enabled: false }
          : chip
      );
      userEditedRef.current = true;
      setChips(next, true);
    };

    const handleAddTag = (e: Event) => {
      const customEvent = e as CustomEvent<{ tag: string }>;
      const tagToAdd = customEvent.detail?.tag;
      if (!tagToAdd) return;

      const current = stateRef.current;
      const exists = current.some(
        (chip) => chip.text.toLowerCase() === tagToAdd.toLowerCase()
      );
      if (!exists) {
        const newChip: TagChipType = {
          id: generateChipId(),
          text: tagToAdd,
          enabled: true,
        };
        userEditedRef.current = true;
        setChips([...current, newChip], true);
      }
    };

    window.addEventListener('tag-chip-editor:disable-tag', handleDisableTag);
    window.addEventListener('tag-chip-editor:add-tag', handleAddTag);
    return () => {
      window.removeEventListener('tag-chip-editor:disable-tag', handleDisableTag);
      window.removeEventListener('tag-chip-editor:add-tag', handleAddTag);
    };
  }, [setChips]);

  // ドラッグ開始時の処理
  const handleDragStart = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    resetCollisionHistory();
  };

  // ドラッグキャンセル時の処理
  const handleDragCancel = () => {
    resetCollisionHistory();
  };

  // ドラッグ完了時の処理
  const handleDragEnd = (event: DragEndEvent) => {
    resetCollisionHistory();

    const { active, over } = event;
    if (state.length <= 1) return;
    if (!over || active.id === over.id) return;

    const oldIndex = state.findIndex((chip) => chip.id === active.id);
    const newIndex = state.findIndex((chip) => chip.id === over.id);

    if (oldIndex !== -1 && newIndex !== -1) {
      userEditedRef.current = true;
      pendingChipCommitRef.current = true;
      const newChips = arrayMove(state, oldIndex, newIndex);
      setChips(newChips, true); // 順序入れ替えを履歴に積む
    }
  };

  // テキストモードトグル処理
  const handleSwitchToTextMode = () => {
    clearTextCommitTimer();
    setExpandedChipId(null);
    const currentStr = chipsToString(state, isAnimaMode);
    setTextValue(currentStr);
    prevChipsString.current = currentStr;
    setIsTextMode(true);
    onTextModeToggle?.(true);
    if (id) {
      window.dispatchEvent(
        new CustomEvent('tag-chip-editor:text-mode-toggle', {
          detail: { id }
        })
      );
    }
  };

  const handleSwitchToChipMode = () => {
    clearTextCommitTimer();
    setExpandedChipId(null);
    const newChips = parseToChips(textValue, isAnimaMode);
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    prevChipsString.current = chipsToString(newChips, isAnimaMode);
    setChips(newChips, true); // 編集確定したテキストを履歴に積む
    setIsTextMode(false);
    onTextModeToggle?.(false);
    if (id) {
      window.dispatchEvent(
        new CustomEvent('tag-chip-editor:text-mode-toggle', {
          detail: { id }
        })
      );
    }
  };

  // Ctrl+Z / Ctrl+Y による Undo/Redo ショートカット
  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') {
      e.preventDefault();
      if (canUndo) {
        userEditedRef.current = true;
        pendingChipCommitRef.current = true;
        undo();
      }
    } else if (
      ((e.ctrlKey || e.metaKey) && e.key === 'y') ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'z')
    ) {
      e.preventDefault();
      if (canRedo) {
        userEditedRef.current = true;
        pendingChipCommitRef.current = true;
        redo();
      }
    }
  };

  // チップのアクションハンドラ
  const handleToggle = (chipId: string) => {
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const next = state.map((chip) =>
      chip.id === chipId ? { ...chip, enabled: !chip.enabled } : chip
    );
    setChips(next, true);
  };

  const handleDelete = (chipId: string) => {
    setExpandedChipId((prev) => (prev === chipId ? null : prev));
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const next = state.filter((chip) => chip.id !== chipId);
    setChips(next, true);
  };

  const handleEdit = (chipId: string, newText: string) => {
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const next = state.map((chip) =>
      chip.id === chipId ? { ...chip, text: newText } : chip
    );
    setChips(next, true);
  };

  const handleDuplicate = (chipId: string) => {
    const index = state.findIndex((chip) => chip.id === chipId);
    if (index === -1) return;
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const chipToDuplicate = state[index];
    const newChip: TagChipType = {
      id: generateChipId(),
      text: chipToDuplicate.text,
      enabled: chipToDuplicate.enabled,
    };
    const next = [...state];
    next.splice(index + 1, 0, newChip);
    setChips(next, true);
  };

  const handleAddTags = (newTexts: string[]) => {
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const newChips = newTexts.map((txt) => ({
      id: generateChipId(),
      text: txt,
      enabled: true,
    }));
    setChips([...state, ...newChips], true);
  };

  const handleRemoveLast = () => {
    if (state.length === 0) return;
    const removed = state[state.length - 1];
    setExpandedChipId((prev) => (prev === removed.id ? null : prev));
    userEditedRef.current = true;
    pendingChipCommitRef.current = true;
    const next = state.slice(0, -1);
    setChips(next, true);
  };

  const handleEditorFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const activeEl = (e.target as HTMLElement | null) ?? null;
    const expandedChipEl =
      (activeEl?.closest?.('[data-ux-tag-chip="true"]') as HTMLElement | null) ?? null;
    notifyFocusChange(true, activeEl, expandedChipEl);
  };

  const handleEditorBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const related = e.relatedTarget as HTMLElement | null;
    if (related && editorContainerRef.current?.contains(related)) {
      return;
    }
    notifyFocusChange(false, related ?? null, null);
  };

  return (
    <div
      ref={editorContainerRef}
      className="w-full flex flex-col gap-1.5"
      id={id}
      onFocus={handleEditorFocus}
      onBlur={handleEditorBlur}
    >
      {/* モードトグルとステータス表示 */}
      <div data-prompt-toolbar="" className="flex flex-wrap items-center gap-1.5 min-w-0 text-xs text-[#A1A1AA]">
        {toolbarStart}
        <span>
          {showModeStatus && (isTextMode ? 'Text Mode (Comma separated)' : 'Chips Mode')}
          {(!isTextMode && (canUndo || canRedo)) && (
            <span className="ml-2 opacity-60">
              ({canUndo ? 'Ctrl+Z: Undo' : ''} {canRedo ? 'Ctrl+Y: Redo' : ''})
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={isTextMode ? handleSwitchToChipMode : handleSwitchToTextMode}
          className="flex items-center gap-1.5 px-2 py-1 bg-[#1F1F25] hover:bg-zinc-800 text-[#E4E4E7] border border-[rgba(255,255,255,0.08)] rounded transition-colors"
        >
          {isTextMode ? (
            <>
              <LayoutGrid size={12} />
              <span>チップモード切替</span>
            </>
          ) : (
            <>
              <FileText size={12} />
              <span>テキスト入力モード切替</span>
            </>
          )}
        </button>
      </div>

      {/* エディタのメイン部分 */}
      <div onKeyDown={handleContainerKeyDown} className="outline-none">
        {isTextMode ? (
          <div className="tag-chip-editor-container">
            <textarea
              value={textValue}
              onChange={(e) => {
                const nextVal = e.target.value;
                userEditedRef.current = false;
                setTextValue(nextVal);
                prevChipsString.current = nextVal;
                const newChips = parseToChips(nextVal, isAnimaMode);
                setChips(newChips, false);
                onChange?.(nextVal);
                onChipsChange?.(newChips);

                const effective = chipsToString(newChips, isAnimaMode);
                clearTextCommitTimer();
                if (nextVal.endsWith(',') || nextVal.endsWith('.')) {
                  emitCommit(effective);
                } else {
                  textCommitTimerRef.current = window.setTimeout(() => {
                    textCommitTimerRef.current = null;
                    emitCommit(effective);
                  }, textCommitDebounceMs);
                }
              }}
              onBlur={() => {
                clearTextCommitTimer();
                const effective = chipsToString(parseToChips(textValue, isAnimaMode), isAnimaMode);
                emitCommit(effective);
              }}
              placeholder={placeholder}
              className="tag-chip-editor-textarea"
            />
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={tagChipCollisionDetection}
            onDragStart={handleDragStart}
            onDragCancel={handleDragCancel}
            onDragEnd={handleDragEnd}
          >
            <div className="tag-chip-editor-container">
              <SortableContext items={state} strategy={horizontalListSortingStrategy}>
                {state.map((chip) => (
                  <TagChip
                    key={chip.id}
                    id={chip.id}
                    text={chip.text}
                    enabled={chip.enabled}
                    isAnimaMode={isAnimaMode}
                    isExpanded={expandedChipId === chip.id}
                    onRequestExpand={(chipId) => setExpandedChipId(chipId)}
                    onRequestCollapse={(chipId) =>
                      setExpandedChipId((prev) => (prev === chipId ? null : prev))
                    }
                    onToggle={handleToggle}
                    onDelete={handleDelete}
                    onEdit={handleEdit}
                    onDuplicate={handleDuplicate}
                  />
                ))}
              </SortableContext>

              {/* 新規タグ入力 */}
              <TagInput
                value={inputValue}
                onChange={setInputValue}
                onAddTags={handleAddTags}
                onRemoveLast={handleRemoveLast}
                placeholder={state.length === 0 ? placeholder : ''}
                isAnimaMode={isAnimaMode}
              />
            </div>
          </DndContext>
        )}
      </div>
    </div>
  );
};

export default TagChipEditor;
