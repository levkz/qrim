import { onBeforeUnmount, onMounted } from 'vue';

export type ShortcutDefinition = {
  /** Key to match (e.g. 'Enter', 'Space', 'Escape', '1', 'a', '/', 'p'). Case-insensitive for letters. */
  key: string;
  /** Require Ctrl (or Meta on macOS when `ctrlOrMeta` is true). */
  ctrl?: boolean;
  /** Match either Ctrl or Meta (Cmd) for cross-platform shortcuts. */
  ctrlOrMeta?: boolean;
  /** Require Shift key. */
  shift?: boolean;
  /** Require Alt/Option key. */
  alt?: boolean;
  /** Allow firing when focus is inside `<input>`, `<textarea>`, `[contenteditable="true"]`, or `.ProseMirror`. */
  allowInInput?: boolean;
  /** Optional predicate; shortcut only triggers when true (or omitted). */
  when?: () => boolean;
  /** Handler invoked when shortcut matches. */
  handler: (event: KeyboardEvent) => void;
};

/**
 * Returns true if the event target (or active element) is an editable input surface
 * where global study/navigation shortcuts must yield unless `allowInInput: true`.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (target.isContentEditable || target.getAttribute('contenteditable') === 'true') {
    return true;
  }
  return target.closest('[contenteditable="true"], .ProseMirror') !== null;
}

function normalizeEventKey(key: string): string {
  if (key === ' ') {
    return 'space';
  }
  return key.toLowerCase();
}

function normalizeBindingKey(key: string): string {
  if (key === ' ') {
    return 'space';
  }
  return key.toLowerCase();
}

/**
 * Matches a KeyboardEvent against a ShortcutDefinition, enforcing ADR-0013
 * focus-yielding and IME composition guards.
 */
export function matchesShortcut(event: KeyboardEvent, def: ShortcutDefinition): boolean {
  if (event.isComposing || event.defaultPrevented) {
    return false;
  }

  if (!def.allowInInput && isEditableTarget(event.target)) {
    return false;
  }

  if (def.when && !def.when()) {
    return false;
  }

  const expectedKey = normalizeBindingKey(def.key);
  const actualKey = normalizeEventKey(event.key);
  if (expectedKey !== actualKey) {
    return false;
  }

  if (def.ctrlOrMeta) {
    if (!event.ctrlKey && !event.metaKey) {
      return false;
    }
  } else {
    const wantCtrl = Boolean(def.ctrl);
    if (event.ctrlKey !== wantCtrl) {
      return false;
    }
    if (event.metaKey) {
      return false;
    }
  }

  if (Boolean(def.shift) !== event.shiftKey) {
    return false;
  }

  if (Boolean(def.alt) !== event.altKey) {
    return false;
  }

  return true;
}

/**
 * Creates a standalone keydown listener for a list of shortcuts and returns a cleanup function.
 */
export function registerShortcuts(
  shortcuts: ReadonlyArray<ShortcutDefinition> | (() => ReadonlyArray<ShortcutDefinition>),
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> | null = typeof window !==
  'undefined'
    ? window
    : null,
): () => void {
  if (!target) {
    return () => {};
  }

  const onKeyDown = (event: Event): void => {
    if (!(event instanceof KeyboardEvent)) {
      return;
    }
    const list = typeof shortcuts === 'function' ? shortcuts() : shortcuts;
    for (const def of list) {
      if (matchesShortcut(event, def)) {
        event.preventDefault();
        def.handler(event);
        return;
      }
    }
  };

  target.addEventListener('keydown', onKeyDown);
  return () => {
    target.removeEventListener('keydown', onKeyDown);
  };
}

/**
 * Vue lifecycle wrapper around `registerShortcuts` that binds on mount and cleans up on unmount.
 */
export function useKeyboardShortcuts(
  shortcuts: ReadonlyArray<ShortcutDefinition> | (() => ReadonlyArray<ShortcutDefinition>),
): void {
  let cleanup: (() => void) | null = null;

  onMounted(() => {
    cleanup = registerShortcuts(shortcuts);
  });

  onBeforeUnmount(() => {
    cleanup?.();
    cleanup = null;
  });
}
