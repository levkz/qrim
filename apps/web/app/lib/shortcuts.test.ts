import { describe, expect, it, vi } from 'vitest';
import { isEditableTarget, matchesShortcut, registerShortcuts } from './shortcuts';

describe('shortcuts', () => {
  it('detects editable targets (input, textarea, contenteditable, ProseMirror)', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const proseMirror = document.createElement('div');
    proseMirror.className = 'ProseMirror';
    const child = document.createElement('p');
    proseMirror.appendChild(child);
    const button = document.createElement('button');

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(editable)).toBe(true);
    expect(isEditableTarget(child)).toBe(true);
    expect(isEditableTarget(button)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('yields global shortcuts when focus is inside an input unless allowInInput is true', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);

    const onEnter = vi.fn();
    const onEscape = vi.fn();
    const onCtrlSlash = vi.fn();

    const cleanup = registerShortcuts([
      { key: 'Enter', handler: onEnter },
      { key: 'Escape', allowInInput: true, handler: onEscape },
      { key: '/', ctrlOrMeta: true, allowInInput: true, handler: onCtrlSlash },
    ]);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onEnter).not.toHaveBeenCalled();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onEscape).toHaveBeenCalledTimes(1);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
    expect(onCtrlSlash).toHaveBeenCalledTimes(1);

    cleanup();
    input.remove();
  });

  it('yields inside .ProseMirror editor unless allowInInput is true', () => {
    const editor = document.createElement('div');
    editor.className = 'ProseMirror';
    const paragraph = document.createElement('p');
    editor.appendChild(paragraph);
    document.body.appendChild(editor);

    const onDigit = vi.fn();
    const onCtrlP = vi.fn();

    const cleanup = registerShortcuts([
      { key: '1', handler: onDigit },
      { key: 'p', ctrlOrMeta: true, allowInInput: true, handler: onCtrlP },
    ]);

    paragraph.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(onDigit).not.toHaveBeenCalled();

    paragraph.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', metaKey: true, bubbles: true }),
    );
    expect(onCtrlP).toHaveBeenCalledTimes(1);

    cleanup();
    editor.remove();
  });

  it('ignores IME composition events and respects when() guards', () => {
    const handler = vi.fn();
    let enabled = false;

    const def = {
      key: 'Space',
      when: () => enabled,
      handler,
    };

    const composingEvent = new KeyboardEvent('keydown', { key: ' ', isComposing: true });
    expect(matchesShortcut(composingEvent, def)).toBe(false);

    const normalEvent = new KeyboardEvent('keydown', { key: ' ' });
    expect(matchesShortcut(normalEvent, def)).toBe(false);

    enabled = true;
    expect(matchesShortcut(normalEvent, def)).toBe(true);
  });

  it('cleans up listener on teardown', () => {
    const handler = vi.fn();
    const cleanup = registerShortcuts([{ key: 's', handler }]);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    expect(handler).toHaveBeenCalledTimes(1);

    cleanup();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
