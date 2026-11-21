import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { X, GripVertical, Copy, Check } from 'lucide-react';
import { parseTagWeight, formatTagWeight, adjustWeight } from './useChipParser';
import { usePromptClipboardStore } from '../../store/usePromptClipboardStore';

export interface TagChipProps {
  id: string;
  text: string;
  enabled: boolean;
  isAnimaMode?: boolean;
  isExpanded?: boolean;
  onRequestExpand?: (id: string) => void;
  onRequestCollapse?: (id: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onDuplicate: (id: string) => void;
}

export const TagChip: React.FC<TagChipProps> = ({
  id,
  text,
  enabled,
  isAnimaMode = false,
  isExpanded,
  onRequestExpand,
  onRequestCollapse,
  onToggle,
  onDelete,
  onEdit,
  onDuplicate,
}) => {
  const [localExpanded, setLocalExpanded] = useState(false);
  const isControlled = isExpanded !== undefined;
  const expanded = isControlled ? isExpanded : localExpanded;

  const [copied, setCopied] = useState(false);
  const copyText = usePromptClipboardStore((s) => s.copyText);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chipRef = useRef<HTMLDivElement | null>(null);
  const isComposingRef = useRef(false);
  const cancelledRef = useRef(false);
  const committedRef = useRef(false);
  const prevExpandedRef = useRef(expanded);

  const { baseText, weight } = parseTagWeight(text);
  const [weightInput, setWeightInput] = useState(weight !== null ? weight.toString() : '1.0');
  const [wordInput, setWordInput] = useState(baseText);

  const wordInputRef = useRef(wordInput);
  wordInputRef.current = wordInput;
  const textRef = useRef(text);
  textRef.current = text;
  const isAnimaModeRef = useRef(isAnimaMode);
  isAnimaModeRef.current = isAnimaMode;
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  useEffect(() => {
    const { baseText: currentBase, weight: currentWeight } = parseTagWeight(text);
    setWeightInput(currentWeight !== null ? currentWeight.toString() : '1.0');
    setWordInput(currentBase);
  }, [text]);

  const requestExpand = useCallback(() => {
    if (!isControlled) {
      setLocalExpanded(true);
    }
    onRequestExpand?.(id);
  }, [id, isControlled, onRequestExpand]);

  const requestCollapse = useCallback(() => {
    if (!isControlled) {
      setLocalExpanded(false);
    }
    onRequestCollapse?.(id);
  }, [id, isControlled, onRequestCollapse]);

  const commitDraft = useCallback(() => {
    if (cancelledRef.current || committedRef.current) return;
    committedRef.current = true;
    const { baseText: currentBase, weight: currentWeight } = parseTagWeight(textRef.current);
    const trimmed = wordInputRef.current.trim();
    if (!trimmed) {
      setWordInput(currentBase);
      return;
    }
    if (trimmed !== currentBase) {
      onEditRef.current(id, formatTagWeight(trimmed, currentWeight, isAnimaModeRef.current));
    }
  }, [id]);

  const commitAndClose = useCallback(() => {
    commitDraft();
    requestCollapse();
  }, [commitDraft, requestCollapse]);

  const cancelAndClose = useCallback(() => {
    cancelledRef.current = true;
    const { baseText: currentBase } = parseTagWeight(textRef.current);
    setWordInput(currentBase);
    requestCollapse();
  }, [requestCollapse]);

  // 展開/折りたたみ遷移時のフォーカス・スクロール・未確定編集の確定処理
  useEffect(() => {
    const wasExpanded = prevExpandedRef.current;
    prevExpandedRef.current = expanded;

    if (!wasExpanded && expanded) {
      cancelledRef.current = false;
      committedRef.current = false;
      const { baseText: currentBase, weight: currentWeight } = parseTagWeight(textRef.current);
      setWordInput(currentBase);
      setWeightInput(currentWeight !== null ? currentWeight.toString() : '1.0');
      chipRef.current?.scrollIntoView?.({ block: 'nearest' });
      textareaRef.current?.focus();
    } else if (wasExpanded && !expanded) {
      if (!cancelledRef.current && !committedRef.current) {
        commitDraft();
      }
    }
  }, [expanded, commitDraft]);

  // 内容に応じて最大4行（112px）まで自動伸長
  useLayoutEffect(() => {
    if (!expanded || !textareaRef.current) return;
    const el = textareaRef.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [expanded, wordInput]);

  // チップ外クリック・タップ検知（別チップクリック時はレイアウトシフト防止のためクリック先に委譲）
  useEffect(() => {
    if (!expanded) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Element | null;
      if (chipRef.current && target && chipRef.current.contains(target)) {
        return;
      }
      if (target?.closest?.('[data-ux-tag-chip="true"]')) {
        return;
      }
      commitAndClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [expanded, commitAndClose]);

  const handleCopyTag = async () => {
    await copyText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // ドラッグ時のインラインスタイル
  const style: React.CSSProperties = {
    transform: isDragging
      ? transform
        ? `${CSS.Transform.toString(transform)} scale(1.05)`
        : 'scale(1.05)'
      : CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 30 : undefined,
    boxShadow: isDragging ? '0 10px 15px -3px rgba(0, 0, 0, 0.3)' : undefined,
  };

  const handleChipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (expanded || isDragging) return;
    requestExpand();
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (expanded || isDragging) return;
    requestExpand();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (expanded) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelAndClose();
      }
      return;
    }

    if (e.key === ' ') {
      e.preventDefault();
      onToggle(id);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onDelete(id);
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
      e.preventDefault();
      onDuplicate(id);
    }
  };

  const handleStepWeight = (delta: number) => {
    const { baseText: currentBase, weight: currentWeight } = parseTagWeight(text);
    const activeBase = wordInput.trim() || currentBase;
    const newWeight = adjustWeight(currentWeight, delta);
    setWeightInput(newWeight.toString());
    const newFormatted = formatTagWeight(activeBase, newWeight, isAnimaMode);
    onEdit(id, newFormatted);
  };

  const handleDirectWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setWeightInput(e.target.value);
  };

  const handleWeightSubmit = () => {
    const parsed = parseFloat(weightInput);
    const { baseText: currentBase } = parseTagWeight(text);
    const activeBase = wordInput.trim() || currentBase;
    if (!isNaN(parsed)) {
      const clamped = Math.max(0, parseFloat(parsed.toFixed(2)));
      setWeightInput(clamped.toString());
      const newFormatted = formatTagWeight(activeBase, clamped, isAnimaMode);
      onEdit(id, newFormatted);
    } else {
      const { weight: currentWeight } = parseTagWeight(text);
      setWeightInput(currentWeight !== null ? currentWeight.toString() : '1.0');
    }
  };

  const handleWeightKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      handleWeightSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelAndClose();
    }
  };

  const handleTextareaBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    if (cancelledRef.current) return;
    const related = e.relatedTarget as Element | null;
    if (related && chipRef.current?.contains(related)) {
      return;
    }
    if (related?.closest?.('[data-ux-tag-chip="true"]')) {
      return;
    }
    commitAndClose();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    const nativeIsComposing = (e.nativeEvent as { isComposing?: boolean }).isComposing === true;
    const eventIsComposing = (e as unknown as { isComposing?: boolean }).isComposing === true;
    const isImeComposing = nativeIsComposing || eventIsComposing || e.keyCode === 229 || isComposingRef.current;

    if (e.key === 'Enter') {
      if (isImeComposing) {
        e.preventDefault();
        return;
      }
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        commitAndClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelAndClose();
    }
  };

  const dragProps = expanded ? {} : { ...attributes, ...listeners };

  const setCombinedRef = (node: HTMLDivElement | null) => {
    chipRef.current = node;
    setNodeRef(node);
  };

  const stepOptions = isAnimaMode
    ? [
        { delta: -1.0, label: '-1.0' },
        { delta: -0.5, label: '-0.5' },
        { delta: 0.5, label: '+0.5' },
        { delta: 1.0, label: '+1.0' },
      ]
    : [
        { delta: -0.3, label: '-0.3' },
        { delta: -0.1, label: '-0.1' },
        { delta: 0.1, label: '+0.1' },
        { delta: 0.3, label: '+0.3' },
      ];

  return (
    <div
      ref={setCombinedRef}
      data-ux-tag-chip="true"
      data-ux-neutral-hover={!expanded && enabled ? 'true' : undefined}
      style={style}
      tabIndex={expanded ? -1 : 0}
      onKeyDown={handleKeyDown}
      onClick={handleChipClick}
      className={
        expanded
          ? 'relative flex flex-col items-stretch w-full basis-full min-w-0 p-2.5 rounded-md border text-sm font-medium transition-colors outline-none touch-manipulation bg-[#18181C] border-[#7C6FDD]'
          : `relative flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-sm font-medium transition-colors select-none outline-none touch-manipulation ${
              !isDragging ? "before:content-[''] before:absolute before:-inset-0.5 before:z-0 active:scale-[0.97] transition-transform" : ''
            } ${
              enabled
                ? 'bg-[#1F1F25] border-[rgba(255,255,255,0.08)] text-[#E4E4E7] [@media(hover:hover)]:hover:border-[rgba(255,255,255,0.15)] focus:border-[#7C6FDD] focus-visible:ring-1 focus-visible:ring-[#7C6FDD]'
                : 'bg-zinc-900 border-dashed border-[rgba(255,255,255,0.05)] text-[#71717A] opacity-50 line-through'
            }`
      }
      title={expanded ? undefined : 'クリックで編集パネルを展開 / Spaceで切替 / Delで削除 / Ctrl+Dで複製'}
      aria-roledescription="ドラッグで並び替え可能"
    >
      {expanded ? (
        <div
          data-ux-tag-chip-panel="true"
          className="w-full min-w-0 flex flex-col gap-2"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              cancelAndClose();
            }
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={wordInput}
            onChange={(e) => setWordInput(e.target.value)}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            onBlur={handleTextareaBlur}
            onKeyDown={handleTextareaKeyDown}
            placeholder="タグ名"
            aria-label="タグ名編集"
            className="w-full min-w-0 min-h-[44px] md:min-h-[2.5rem] px-2.5 py-2 bg-[#1F1F25] border border-[rgba(255,255,255,0.12)] rounded text-[#E4E4E7] text-sm leading-6 whitespace-pre-wrap break-words overflow-x-hidden overflow-y-auto resize-none max-h-[7rem] focus:outline-none focus:border-[#7C6FDD] touch-manipulation"
          />

          <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 text-[#A1A1AA]">
              <span className="shrink-0">強度 (Weight)</span>
              <input
                type="number"
                step={isAnimaMode ? '0.5' : '0.1'}
                value={weightInput}
                onChange={handleDirectWeightChange}
                onBlur={handleWeightSubmit}
                onKeyDown={handleWeightKeyDown}
                aria-label="強度"
                className="w-20 min-h-[44px] min-w-[44px] md:min-h-7 md:min-w-0 md:w-16 px-2 py-1 bg-[#1F1F25] border border-[rgba(255,255,255,0.1)] rounded text-right text-[#E4E4E7] focus:outline-none focus:border-[#7C6FDD] touch-manipulation"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyTag}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-7 md:min-w-0 px-2.5 py-1 rounded bg-[#1F1F25] border border-[rgba(255,255,255,0.12)] text-zinc-300 hover:text-white hover:border-[#7C6FDD] transition-colors shrink-0 touch-manipulation"
                title="タグをコピー"
                aria-label="タグをコピー"
              >
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </button>
              <button
                type="button"
                onClick={() => onToggle(id)}
                className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-7 md:min-w-0 px-2.5 py-1 rounded text-xs font-medium transition-colors shrink-0 touch-manipulation ${
                  enabled
                    ? 'bg-[#3ecf8e] text-zinc-950 font-bold hover:bg-[#3ecf8e]/90'
                    : 'bg-zinc-700 text-zinc-300 hover:bg-zinc-600'
                }`}
              >
                {enabled ? '有効' : '無効'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(id);
                }}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] md:min-h-7 md:min-w-0 px-2.5 py-1 rounded bg-[#1F1F25] border border-[rgba(255,255,255,0.12)] text-zinc-300 hover:text-red-400 hover:border-red-400/50 transition-colors shrink-0 touch-manipulation"
                title="タグを削除"
                aria-label={`タグ ${text} を削除`}
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 min-w-0">
            {stepOptions.map(({ delta, label }) => (
              <button
                key={label}
                type="button"
                onClick={() => handleStepWeight(delta)}
                className="min-h-[44px] min-w-[44px] md:min-h-7 md:min-w-0 px-1.5 py-1 bg-[#1F1F25] hover:bg-zinc-700 text-xs text-[#E4E4E7] rounded border border-[rgba(255,255,255,0.05)] text-center transition-colors font-mono touch-manipulation"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* ドラッグハンドル */}
          <div
            {...dragProps}
            onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
            className="relative z-10 cursor-grab text-zinc-500 hover:text-zinc-300 active:cursor-grabbing p-0.5 touch-none select-none"
            style={{ touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none' }}
            onContextMenu={(e: React.MouseEvent<HTMLDivElement>) => e.preventDefault()}
            title="ドラッグして並び替え"
            aria-label="並び替えハンドル"
          >
            <GripVertical size={14} />
          </div>

          {/* テキスト */}
          <span
            onDoubleClick={handleDoubleClick}
            onClick={handleChipClick}
            className="relative z-10 cursor-pointer flex-grow min-w-0 break-all"
          >
            {text}
          </span>

          {/* 削除ボタン */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(id);
            }}
            className="relative z-10 text-zinc-500 hover:text-zinc-300 rounded p-0.5 transition-colors focus:outline-none focus:ring-1 focus:ring-zinc-400"
            aria-label={`タグ ${text} を削除`}
          >
            <X size={13} />
          </button>
        </>
      )}
    </div>
  );
};
