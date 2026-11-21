import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useState } from 'react';
import { TagChip } from '../TagChip';
import { TagChipViewer } from '../../TagChipViewer';

const mockSortableState = {
  isDragging: false,
};

vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    useSortable: (args: any) => {
      const orig = actual.useSortable(args);
      return {
        ...orig,
        ...(mockSortableState.isDragging ? { isDragging: true } : {}),
      };
    },
  };
});

describe('TagChip', () => {
  const mockOnEdit = vi.fn();
  const mockOnDelete = vi.fn();
  const mockOnToggle = vi.fn();
  const mockOnDuplicate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders text and active/inactive styles correctly', () => {
    // Active style
    const { rerender } = render(
      <TagChip
        id="1"
        text="active-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );
    expect(screen.getByText('active-tag')).toBeInTheDocument();
    
    // Inactive style
    rerender(
      <TagChip
        id="1"
        text="inactive-tag"
        enabled={false}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );
    expect(screen.getByText('inactive-tag')).toBeInTheDocument();
  });

  it('[REQ-434/AC-13] enters expanded mode on double click, focuses textarea, and calls onEdit on Enter', () => {
    render(
      <TagChip
        id="1"
        text="editable-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const tagText = screen.getByText('editable-tag');
    fireEvent.doubleClick(tagText);

    const textarea = screen.getByRole('textbox', { name: 'タグ名編集' });
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveValue('editable-tag');

    // Type and press Enter
    fireEvent.change(textarea, { target: { value: 'edited-tag' } });
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter' });

    expect(mockOnEdit).toHaveBeenCalledWith('1', 'edited-tag');
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();
  });

  it('restores original baseText if edited to be empty without calling onDelete', () => {
    render(
      <TagChip
        id="1"
        text="editable-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const tagText = screen.getByText('editable-tag');
    fireEvent.doubleClick(tagText);

    const textarea = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(textarea, { target: { value: '' } });
    fireEvent.blur(textarea);

    expect(mockOnDelete).not.toHaveBeenCalled();
    expect(mockOnEdit).not.toHaveBeenCalled();
    expect(screen.getByText('editable-tag')).toBeInTheDocument();
  });

  it('calls onDelete when the delete button is clicked', () => {
    render(
      <TagChip
        id="1"
        text="deletable-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const callsBeforeClick = mockOnDelete.mock.calls.length;
    const deleteBtn = screen.getByRole('button', { name: /タグ deletable-tag を削除/ });
    fireEvent.click(deleteBtn);

    expect(mockOnDelete).toHaveBeenCalledTimes(callsBeforeClick + 1);
    expect(mockOnDelete).toHaveBeenCalledWith('1');
  });

  it('calls onToggle, onDelete, and onDuplicate based on keyboard shortcuts when not editing', () => {
    render(
      <TagChip
        id="1"
        text="shortcut-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const chipContainer = screen.getByText('shortcut-tag').closest('div')!;

    // Space to toggle
    fireEvent.keyDown(chipContainer, { key: ' ', code: 'Space' });
    expect(mockOnToggle).toHaveBeenCalledWith('1');

    // Delete key to delete
    fireEvent.keyDown(chipContainer, { key: 'Delete', code: 'Delete' });
    expect(mockOnDelete).toHaveBeenCalledWith('1');

    // Ctrl+D to duplicate
    fireEvent.keyDown(chipContainer, { key: 'd', code: 'KeyD', ctrlKey: true });
    expect(mockOnDuplicate).toHaveBeenCalledWith('1');
  });

  it('opens submenu on single click and allows toggling enabled status', () => {
    render(
      <TagChip
        id="1"
        text="menu-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const tagText = screen.getByText('menu-tag');
    fireEvent.click(tagText);

    // Submenu is open: shows weight label and toggle button
    expect(screen.getByText('強度 (Weight)')).toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: '有効' });
    fireEvent.click(toggleBtn);

    expect(mockOnToggle).toHaveBeenCalledWith('1');
  });

  it('adjusts weight using step buttons in standard mode ([-0.3, -0.1, +0.1, +0.3])', () => {
    render(
      <TagChip
        id="1"
        text="1girl"
        enabled={true}
        isAnimaMode={false}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('1girl'));
    expect(screen.getByRole('button', { name: '-0.3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '-0.1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+0.1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+0.3' })).toBeInTheDocument();

    const plusPointThree = screen.getByRole('button', { name: '+0.3' });
    fireEvent.click(plusPointThree);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:1.3)');

    const plusPointOne = screen.getByRole('button', { name: '+0.1' });
    fireEvent.click(plusPointOne);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:1.1)');

    const minusPointOne = screen.getByRole('button', { name: '-0.1' });
    fireEvent.click(minusPointOne);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:0.9)');

    const minusPointThree = screen.getByRole('button', { name: '-0.3' });
    fireEvent.click(minusPointThree);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:0.7)');
  });

  it('adjusts weight using step buttons in anima mode ([-1.0, -0.5, +0.5, +1.0])', () => {
    render(
      <TagChip
        id="1"
        text="1girl"
        enabled={true}
        isAnimaMode={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('1girl'));
    expect(screen.getByRole('button', { name: '-1.0' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '-0.5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+0.5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+1.0' })).toBeInTheDocument();

    const plusPointFive = screen.getByRole('button', { name: '+0.5' });
    fireEvent.click(plusPointFive);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:1.5)');

    const plusOne = screen.getByRole('button', { name: '+1.0' });
    fireEvent.click(plusOne);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:2)');

    const minusPointFive = screen.getByRole('button', { name: '-0.5' });
    fireEvent.click(minusPointFive);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:0.5)');

    const minusOne = screen.getByRole('button', { name: '-1.0' });
    fireEvent.click(minusOne);
    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:0)');
  });

  it('adjusts weight by direct number input in submenu in anima mode', () => {
    render(
      <TagChip
        id="1"
        text="1girl"
        enabled={true}
        isAnimaMode={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('1girl'));
    const numInput = screen.getByRole('spinbutton');
    expect(numInput).toHaveValue(1);

    fireEvent.change(numInput, { target: { value: '1.35' } });
    fireEvent.keyDown(numInput, { key: 'Enter', code: 'Enter' });

    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:1.35)');
  });

  it('adjusts weight by direct number input in submenu', () => {
    render(
      <TagChip
        id="1"
        text="1girl"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('1girl'));
    const numInput = screen.getByRole('spinbutton');
    expect(numInput).toHaveValue(1);

    fireEvent.change(numInput, { target: { value: '1.35' } });
    fireEvent.keyDown(numInput, { key: 'Enter', code: 'Enter' });

    expect(mockOnEdit).toHaveBeenCalledWith('1', '(1girl:1.35)');
  });

  it('closes submenu on outside click or Escape key', () => {
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <TagChip
          id="1"
          text="escape-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      </div>
    );

    const tagText = screen.getByText('escape-tag');
    const chipContainer = tagText.closest('div')!;

    // Open submenu
    fireEvent.click(tagText);
    expect(screen.getByText('強度 (Weight)')).toBeInTheDocument();

    // Press Escape
    fireEvent.keyDown(chipContainer, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByText('強度 (Weight)')).not.toBeInTheDocument();

    // Reopen and click outside
    fireEvent.click(screen.getByText('escape-tag'));
    expect(screen.getByText('強度 (Weight)')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByText('強度 (Weight)')).not.toBeInTheDocument();
  });

  it('allows editing the tag word in the submenu while preserving weight on Enter and blur', () => {
    render(
      <TagChip
        id="1"
        text="(looking back:1.2)"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('(looking back:1.2)'));

    const wordInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    expect(wordInput).toHaveValue('looking back');

    // Change word and press Enter (commits and collapses)
    fireEvent.change(wordInput, { target: { value: 'looking away' } });
    fireEvent.keyDown(wordInput, { key: 'Enter', code: 'Enter' });

    expect(mockOnEdit).toHaveBeenCalledWith('1', '(looking away:1.2)');
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();

    // Reopen and test external onBlur commit
    mockOnEdit.mockClear();
    fireEvent.click(screen.getByText('(looking back:1.2)'));
    const reopenedInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(reopenedInput, { target: { value: 'solo' } });
    fireEvent.blur(reopenedInput, { relatedTarget: null });

    expect(mockOnEdit).toHaveBeenCalledWith('1', '(solo:1.2)');
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();
  });

  it('keeps a removed trailing period from returning after a submenu strength edit in anima mode', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const onToggle = vi.fn();
    const onDuplicate = vi.fn();
    const { rerender } = render(
      <TagChip
        id="period-tag"
        text="word."
        enabled={true}
        isAnimaMode={true}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggle={onToggle}
        onDuplicate={onDuplicate}
      />
    );

    fireEvent.click(screen.getByText('word.'));
    const wordInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(wordInput, { target: { value: 'word' } });
    fireEvent.keyDown(wordInput, { key: 'Enter', code: 'Enter' });

    expect(onEdit).toHaveBeenLastCalledWith('period-tag', 'word');

    rerender(
      <TagChip
        id="period-tag"
        text="word"
        enabled={true}
        isAnimaMode={true}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggle={onToggle}
        onDuplicate={onDuplicate}
      />
    );

    fireEvent.click(screen.getByText('word'));
    fireEvent.click(screen.getByRole('button', { name: '+0.5' }));
    expect(onEdit).toHaveBeenLastCalledWith('period-tag', '(word:1.5)');
  });

  it('preserves a trailing period when strength changes and the tag still has one', () => {
    const onEdit = vi.fn();
    render(
      <TagChip
        id="period-tag"
        text="word."
        enabled={true}
        isAnimaMode={true}
        onEdit={onEdit}
        onDelete={vi.fn()}
        onToggle={vi.fn()}
        onDuplicate={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('word.'));
    fireEvent.click(screen.getByRole('button', { name: '+0.5' }));

    expect(onEdit).toHaveBeenCalledWith('period-tag', '(word:1.5).');
  });

  it('restores original baseText when word is cleared to empty in submenu', () => {
    render(
      <TagChip
        id="1"
        text="masterpiece"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('masterpiece'));

    const wordInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    expect(wordInput).toHaveValue('masterpiece');

    // Clear text and blur -> restores original baseText and closes
    mockOnEdit.mockClear();
    mockOnDelete.mockClear();
    fireEvent.change(wordInput, { target: { value: '   ' } });
    fireEvent.blur(wordInput);

    expect(mockOnEdit).not.toHaveBeenCalled();
    expect(mockOnDelete).not.toHaveBeenCalled();
    expect(screen.getByText('masterpiece')).toBeInTheDocument();
  });

  it('cancels word edit and closes submenu on Escape key in word input', () => {
    render(
      <TagChip
        id="1"
        text="1girl"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('1girl'));

    const wordInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(wordInput, { target: { value: '2girls' } });

    // Press Escape
    fireEvent.keyDown(wordInput, { key: 'Escape', code: 'Escape' });

    expect(mockOnEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();
  });

  it('does not trigger parent chip shortcuts (Space, Delete) when typing in word input', () => {
    render(
      <TagChip
        id="1"
        text="test-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('test-tag'));

    const wordInput = screen.getByRole('textbox', { name: 'タグ名編集' });
    mockOnToggle.mockClear();
    mockOnDelete.mockClear();

    // Type Space and Delete in word input
    fireEvent.keyDown(wordInput, { key: ' ', code: 'Space' });
    expect(mockOnToggle).not.toHaveBeenCalled();

    fireEvent.keyDown(wordInput, { key: 'Delete', code: 'Delete' });
    expect(mockOnDelete).not.toHaveBeenCalled();
  });

  it('copies tag text to clipboard when copy button in submenu is clicked', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(
      <TagChip
        id="1"
        text="masterpiece, 1girl"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('masterpiece, 1girl'));

    const copyBtn = screen.getByRole('button', { name: 'タグをコピー' });
    expect(copyBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeTextMock).toHaveBeenCalledWith('masterpiece, 1girl');
  });

  it('prevents Backspace, Delete, Space, and Ctrl+D in weight input from triggering parent shortcuts', () => {
    mockOnEdit.mockClear();
    mockOnDelete.mockClear();
    mockOnToggle.mockClear();
    mockOnDuplicate.mockClear();

    render(
      <TagChip
        id="1"
        text="weight-keyboard-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open submenu
    fireEvent.click(screen.getByText('weight-keyboard-tag'));
    const numInput = screen.getByRole('spinbutton');
    expect(numInput).toBeInTheDocument();

    // Backspace in weight input should not delete the chip
    fireEvent.keyDown(numInput, { key: 'Backspace', code: 'Backspace' });
    expect(mockOnDelete).not.toHaveBeenCalled();

    // Delete in weight input should not delete the chip
    fireEvent.keyDown(numInput, { key: 'Delete', code: 'Delete' });
    expect(mockOnDelete).not.toHaveBeenCalled();

    // Space in weight input should not toggle the chip
    fireEvent.keyDown(numInput, { key: ' ', code: 'Space' });
    expect(mockOnToggle).not.toHaveBeenCalled();

    // Ctrl+D in weight input should not duplicate the chip
    fireEvent.keyDown(numInput, { key: 'd', code: 'KeyD', ctrlKey: true });
    expect(mockOnDuplicate).not.toHaveBeenCalled();
  });

  it('stops keyboard propagation in expanded panel and closes panel on Escape', () => {
    render(
      <TagChip
        id="1"
        text="container-key-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    // Open expanded panel
    fireEvent.click(screen.getByText('container-key-tag'));
    const submenuHeading = screen.getByText('強度 (Weight)');
    const panelContainer = submenuHeading.closest('[data-ux-tag-chip-panel="true"]')!;
    expect(panelContainer).toBeInTheDocument();

    // Delete inside panel container should not trigger onDelete
    fireEvent.keyDown(panelContainer, { key: 'Delete', code: 'Delete' });
    expect(mockOnDelete).not.toHaveBeenCalled();

    // Space inside panel container should not trigger onToggle
    fireEvent.keyDown(panelContainer, { key: ' ', code: 'Space' });
    expect(mockOnToggle).not.toHaveBeenCalled();

    // Ctrl+D inside panel container should not trigger onDuplicate
    fireEvent.keyDown(panelContainer, { key: 'd', code: 'KeyD', ctrlKey: true });
    expect(mockOnDuplicate).not.toHaveBeenCalled();

    // Escape inside panel container should close panel without triggering parent shortcuts
    fireEvent.keyDown(panelContainer, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByText('強度 (Weight)')).not.toBeInTheDocument();
  });

  it('[REQ-434/AC-4] removes translation button and TagChipTranslationCard from expanded panel', () => {
    render(
      <TagChip
        id="1"
        text="no-translate-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('no-translate-tag'));
    expect(screen.queryByRole('button', { name: /翻訳|和訳/ })).not.toBeInTheDocument();
    expect(screen.queryByText('翻訳')).not.toBeInTheDocument();
    expect(screen.queryByTestId('translation-card')).not.toBeInTheDocument();
  });

  it('[REQ-434/AC-13] expands in-place with w-full basis-full and a single textarea (no popover)', () => {
    const { container } = render(
      <TagChip
        id="1"
        text="(inline-expand:1.2)"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    const chipEl = container.querySelector('[data-ux-tag-chip="true"]') as HTMLElement;
    expect(chipEl.className).toContain('px-2.5');
    expect(chipEl.className).toContain('py-1');
    expect(chipEl.className).toContain('gap-1.5');
    expect(chipEl.className).not.toContain('basis-full');

    fireEvent.click(screen.getByText('(inline-expand:1.2)'));

    expect(chipEl.className).toContain('w-full');
    expect(chipEl.className).toContain('basis-full');
    expect(container.querySelector('.absolute')).not.toBeInTheDocument();

    const textboxes = screen.getAllByRole('textbox');
    expect(textboxes).toHaveLength(1);
    expect(textboxes[0].tagName).toBe('TEXTAREA');
    expect(textboxes[0]).toHaveValue('inline-expand');
  });

  it('[REQ-434/AC-14] wraps long tags, auto-resizes up to 4 lines (112px), and scrolls vertically when overflowing', () => {
    const longTag = 'very_long_descriptive_tag_'.repeat(6); // > 120 chars
    expect(longTag.length).toBeGreaterThanOrEqual(120);

    render(
      <TagChip
        id="long-1"
        text={longTag}
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText(longTag));
    const textarea = screen.getByRole('textbox', { name: 'タグ名編集' }) as HTMLTextAreaElement;

    expect(textarea.className).toContain('whitespace-pre-wrap');
    expect(textarea.className).toContain('break-words');
    expect(textarea.className).toContain('overflow-x-hidden');
    expect(textarea.className).toContain('overflow-y-auto');
    expect(textarea.className).toContain('resize-none');
    expect(textarea.className).toContain('leading-6');
    expect(textarea.className).toContain('max-h-[7rem]');

    // Simulate scrollHeight growing beyond 4 lines (112px)
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 180 });
    fireEvent.change(textarea, { target: { value: `${longTag}extra` } });
    expect(textarea.style.height).toBe('112px');

    // Simulate scrollHeight within 4 lines
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 72 });
    fireEvent.change(textarea, { target: { value: 'shorter tag' } });
    expect(textarea.style.height).toBe('72px');
  });

  it('[REQ-434/AC-15] reverts to plain base tag when weight is set to 1.0 in expanded panel', () => {
    render(
      <TagChip
        id="w-1"
        text="(masterpiece:1.2)"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('(masterpiece:1.2)'));
    const numInput = screen.getByRole('spinbutton');
    fireEvent.change(numInput, { target: { value: '1.0' } });
    fireEvent.keyDown(numInput, { key: 'Enter', code: 'Enter' });

    expect(mockOnEdit).toHaveBeenCalledWith('w-1', 'masterpiece');
  });

  it('[REQ-434/AC-16] commits on non-IME Enter and external blur, cancels on Escape, and ignores IME Enter', () => {
    const onEdit = vi.fn();
    const { container } = render(
      <div>
        <button type="button" data-testid="external-focus">External</button>
        <TagChip
          id="ime-1"
          text="(initial:1.2)"
          enabled={true}
          onEdit={onEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      </div>
    );

    fireEvent.click(screen.getByText('(initial:1.2)'));
    const textarea = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(textarea, { target: { value: '変換候補' } });

    // 1. Japanese IME composition Enter (isComposing / keyCode 229 / compositionStart)
    fireEvent.compositionStart(textarea);
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', keyCode: 229 });
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'タグ名編集' })).toBeInTheDocument();

    fireEvent.compositionEnd(textarea);
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', isComposing: true });
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'タグ名編集' })).toBeInTheDocument();

    // 2. Modified Enter (Shift+Enter) should not commit & close
    fireEvent.keyDown(textarea, { key: 'Enter', code: 'Enter', shiftKey: true });
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'タグ名編集' })).toBeInTheDocument();

    // 3. Blur to a button inside the same chip panel keeps panel open
    const copyBtn = screen.getByRole('button', { name: 'タグをコピー' });
    fireEvent.blur(textarea, { relatedTarget: copyBtn });
    expect(screen.getByRole('textbox', { name: 'タグ名編集' })).toBeInTheDocument();

    // 4. Escape cancels draft and closes without calling onEdit
    fireEvent.keyDown(textarea, { key: 'Escape', code: 'Escape' });
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();

    // 5. Reopen, edit, and external blur commits once preserving weight and closes
    fireEvent.click(screen.getByText('(initial:1.2)'));
    const textarea2 = screen.getByRole('textbox', { name: 'タグ名編集' });
    fireEvent.change(textarea2, { target: { value: 'committed' } });
    fireEvent.blur(textarea2, { relatedTarget: screen.getByTestId('external-focus') });
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith('ime-1', '(committed:1.2)');
    expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();
    expect(container.querySelector('[data-ux-tag-chip="true"]')).toBeInTheDocument();
  });

  it('[REQ-434/AC-17] stops propagation of Backspace, Delete, Space, and Ctrl+D inside expanded textarea', () => {
    render(
      <TagChip
        id="prop-1"
        text="prop-tag"
        enabled={true}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onToggle={mockOnToggle}
        onDuplicate={mockOnDuplicate}
      />
    );

    fireEvent.click(screen.getByText('prop-tag'));
    const textarea = screen.getByRole('textbox', { name: 'タグ名編集' });

    fireEvent.keyDown(textarea, { key: 'Backspace', code: 'Backspace' });
    fireEvent.keyDown(textarea, { key: 'Delete', code: 'Delete' });
    fireEvent.keyDown(textarea, { key: ' ', code: 'Space' });
    fireEvent.keyDown(textarea, { key: 'd', code: 'KeyD', ctrlKey: true });

    expect(mockOnDelete).not.toHaveBeenCalled();
    expect(mockOnToggle).not.toHaveBeenCalled();
    expect(mockOnDuplicate).not.toHaveBeenCalled();
  });

  describe('Hit-Slop and touch feedback', () => {
    it('[REQ-338/AC-5] applies touch-manipulation, active scale, compact hit-slop, and focus ring to TagChip', () => {
      const { container } = render(
        <TagChip
          id="1"
          text="touch-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      const chipEl = container.querySelector('[data-ux-tag-chip="true"]');
      expect(chipEl).toBeInTheDocument();
      expect(chipEl?.className).toContain('touch-manipulation');
      expect(chipEl?.className).toContain('active:scale-[0.97]');
      expect(chipEl?.className).toContain('transition-transform');
      expect(chipEl?.className).toContain('before:-inset-0.5');
      expect(chipEl?.className).toContain('before:z-0');
      // Must not use wide before:-inset-2 which causes overlap in gap-1.5
      expect(chipEl?.className).not.toContain('before:-inset-2');
      // Accessibility focus ring
      expect(chipEl?.className).toContain('focus-visible:ring-1');
      expect(chipEl?.className).toContain('focus-visible:ring-[#7C6FDD]');
    });

    it('[REQ-338/AC-5] opens expanded panel when clicking chip body / hit-slop outside text', () => {
      const { container } = render(
        <TagChip
          id="1"
          text="hitslop-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      const chipEl = container.querySelector('[data-ux-tag-chip="true"]')!;
      fireEvent.click(chipEl);
      expect(screen.getByRole('textbox', { name: 'タグ名編集' })).toBeInTheDocument();
      expect(chipEl.className).not.toContain('before:-inset-0.5');
      expect(chipEl.className).not.toContain('active:scale-[0.97]');
    });

    it('[REQ-357/AC-1] keeps the drag handle, text, and delete button above the hit-slop layer', () => {
      render(
        <TagChip
          id="layered"
          text="layered-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      expect(screen.getByLabelText('並び替えハンドル').className).toContain('relative z-10');
      expect(screen.getByText('layered-tag').className).toContain('relative z-10');
      expect(screen.getByRole('button', { name: 'タグ layered-tag を削除' }).className).toContain('relative z-10');
    });

    it('[REQ-357/AC-1] keeps the submenu open while step buttons and the enabled toggle are used', () => {
      const onEdit = vi.fn();
      const InteractiveTagChip = () => {
        const [text, setText] = useState('(interactive:1.0)');
        return (
          <TagChip
            id="interactive"
            text={text}
            enabled={true}
            onEdit={(id, nextText) => {
              onEdit(id, nextText);
              setText(nextText);
            }}
            onDelete={mockOnDelete}
            onToggle={mockOnToggle}
            onDuplicate={mockOnDuplicate}
          />
        );
      };
      render(<InteractiveTagChip />);

      fireEvent.click(screen.getByText('(interactive:1.0)'));
      fireEvent.click(screen.getByRole('button', { name: '+0.1' }));
      fireEvent.click(screen.getByRole('button', { name: '+0.1' }));
      expect(onEdit).toHaveBeenNthCalledWith(1, 'interactive', '(interactive:1.1)');
      expect(onEdit).toHaveBeenNthCalledWith(2, 'interactive', '(interactive:1.2)');
      expect(screen.getByText('強度 (Weight)')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '有効' }));
      expect(mockOnToggle).toHaveBeenCalledTimes(1);
      expect(mockOnToggle).toHaveBeenCalledWith('interactive');
      expect(screen.getByText('強度 (Weight)')).toBeInTheDocument();
    });

    it('[REQ-357/AC-1] does not expand when clicking drag handle', () => {
      render(
        <TagChip
          id="1"
          text="drag-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      const handle = screen.getByLabelText('並び替えハンドル');
      fireEvent.click(handle);
      expect(screen.queryByRole('textbox', { name: 'タグ名編集' })).not.toBeInTheDocument();
    });

    it('[REQ-338/AC-5] disables active scale and hit-slop while in expanded mode', () => {
      render(
        <TagChip
          id="1"
          text="editing-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      fireEvent.doubleClick(screen.getByText('editing-tag'));
      const chipEl = screen.getByRole('textbox', { name: 'タグ名編集' }).closest('[data-ux-tag-chip="true"]');
      expect(chipEl?.className).not.toContain('before:-inset-0.5');
      expect(chipEl?.className).not.toContain('active:scale-[0.97]');
    });

    it('[REQ-338/AC-5] TagChipViewer applies compact hit-slop, touch-manipulation, and handles proximity hit snap', () => {
      const onTagClick = vi.fn();
      const { container } = render(
        <TagChipViewer tags={['cat', 'dog']} onTagClick={onTagClick} />
      );

      const chips = container.querySelectorAll('[data-ux-tag-chip="true"]');
      expect(chips).toHaveLength(2);
      expect(chips[0].className).toContain('touch-manipulation');
      expect(chips[0].className).toContain('active:scale-[0.97]');
      expect(chips[0].className).toContain('before:-inset-0.5');
      expect(chips[0].className).not.toContain('before:-inset-2');

      // Proximity Hit Snap via container onTouchEnd
      const chipsContainer = container.querySelector('.flex.flex-wrap')!;

      vi.spyOn(chips[0], 'getBoundingClientRect').mockReturnValue({
        left: 10,
        right: 40,
        top: 10,
        bottom: 30,
        width: 30,
        height: 20,
        x: 10,
        y: 10,
        toJSON: () => {},
      });
      vi.spyOn(chips[1], 'getBoundingClientRect').mockReturnValue({
        left: 50,
        right: 80,
        top: 10,
        bottom: 30,
        width: 30,
        height: 20,
        x: 50,
        y: 10,
        toJSON: () => {},
      });

      // Touch near first chip (x=44, y=20 - in the gap between chip 0 and chip 1, closer to chip 0)
      fireEvent.touchEnd(chipsContainer, {
        changedTouches: [{ clientX: 44, clientY: 20 }],
      });

      expect(onTagClick).toHaveBeenCalledWith('cat');
    });
  });

  describe('REQ-434: TagChip mobile 44px controls, scrollIntoView, and core capabilities', () => {
    it('[REQ-371/AC-3] sets inline style zIndex to 30 when isDragging is true (below fixed bar z-40)', () => {
      mockSortableState.isDragging = true;
      try {
        const { container } = render(
          <TagChip
            id="drag-1"
            text="dragging-tag"
            enabled={true}
            onEdit={mockOnEdit}
            onDelete={mockOnDelete}
            onToggle={mockOnToggle}
            onDuplicate={mockOnDuplicate}
          />
        );
        const chip = container.querySelector('[data-ux-tag-chip="true"]') as HTMLElement;
        expect(chip).toBeInTheDocument();
        expect(chip.style.zIndex).toBe('30');
      } finally {
        mockSortableState.isDragging = false;
      }
    });

    it('[REQ-434/AC-19] applies 44x44px mobile touch targets and calls scrollIntoView({ block: "nearest" }) on expand', () => {
      const { container } = render(
        <TagChip
          id="mobile-chip"
          text="mobile-tag"
          enabled={true}
          onEdit={mockOnEdit}
          onDelete={mockOnDelete}
          onToggle={mockOnToggle}
          onDuplicate={mockOnDuplicate}
        />
      );

      const chip = container.querySelector('[data-ux-tag-chip="true"]') as HTMLElement;
      const scrollSpy = vi.fn();
      chip.scrollIntoView = scrollSpy;

      fireEvent.click(screen.getByText('mobile-tag'));

      expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest' });

      const controls: HTMLElement[] = [
        screen.getByRole('button', { name: 'タグをコピー' }),
        screen.getByRole('button', { name: '有効' }),
        screen.getByRole('button', { name: 'タグ mobile-tag を削除' }),
        screen.getByRole('spinbutton'),
        screen.getByRole('button', { name: '-0.3' }),
        screen.getByRole('button', { name: '-0.1' }),
        screen.getByRole('button', { name: '+0.1' }),
        screen.getByRole('button', { name: '+0.3' }),
      ];

      for (const ctrl of controls) {
        expect(ctrl.className).toContain('min-h-[44px]');
        expect(ctrl.className).toContain('min-w-[44px]');
        expect(ctrl.className).toContain('touch-manipulation');
      }
    });

    it('[REQ-371/AC-6] preserves all core TagChip capabilities (display, edit, delete, duplicate, weight adjustment) across standard and lora tags', () => {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const onToggle = vi.fn();
      const onDuplicate = vi.fn();

      const { rerender } = render(
        <TagChip
          id="core-1"
          text="(masterpiece:1.2)"
          enabled={true}
          onEdit={onEdit}
          onDelete={onDelete}
          onToggle={onToggle}
          onDuplicate={onDuplicate}
        />
      );

      expect(screen.getByText('(masterpiece:1.2)')).toBeInTheDocument();

      // Double-click to enter expanded edit mode (preserves weight)
      fireEvent.doubleClick(screen.getByText('(masterpiece:1.2)'));
      const editTextarea = screen.getByRole('textbox', { name: 'タグ名編集' });
      expect(editTextarea).toHaveValue('masterpiece');
      fireEvent.change(editTextarea, { target: { value: 'high quality' } });
      fireEvent.keyDown(editTextarea, { key: 'Enter' });
      expect(onEdit).toHaveBeenCalledWith('core-1', '(high quality:1.2)');

      // Delete button
      const deleteBtn = screen.getByLabelText('タグ (masterpiece:1.2) を削除');
      fireEvent.click(deleteBtn);
      expect(onDelete).toHaveBeenCalledWith('core-1');

      // Test LoRA syntax / Tag Set style tag
      rerender(
        <TagChip
          id="lora-1"
          text="<lora:detail_slider:0.8>"
          enabled={true}
          onEdit={onEdit}
          onDelete={onDelete}
          onToggle={onToggle}
          onDuplicate={onDuplicate}
        />
      );
      expect(screen.getByText('<lora:detail_slider:0.8>')).toBeInTheDocument();

      // Keyboard shortcut: Space to toggle
      const chipEl = screen.getByText('<lora:detail_slider:0.8>').closest('[data-ux-tag-chip="true"]')!;
      fireEvent.keyDown(chipEl, { key: ' ' });
      expect(onToggle).toHaveBeenCalledWith('lora-1');

      // Keyboard shortcut: Ctrl+D to duplicate
      fireEvent.keyDown(chipEl, { key: 'd', ctrlKey: true });
      expect(onDuplicate).toHaveBeenCalledWith('lora-1');
    });
  });
});
