import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useWorkspaceStore } from './workspace';

describe('useWorkspaceStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('initializes with compose enabled, approximate accent mode, and theory drawer closed', () => {
    const store = useWorkspaceStore();

    expect(store.composeEnabled).toBe(true);
    expect(store.accentMode).toBe('approximate');
    expect(store.theoryDrawerOpen).toBe(false);
    expect(store.activeTheoryRef).toBeNull();
  });

  it('toggles compose mode', () => {
    const store = useWorkspaceStore();

    store.toggleCompose();
    expect(store.composeEnabled).toBe(false);

    store.toggleCompose();
    expect(store.composeEnabled).toBe(true);
  });

  it('updates accent grading mode between approximate and strict', () => {
    const store = useWorkspaceStore();

    store.setAccentMode('strict');
    expect(store.accentMode).toBe('strict');

    store.setAccentMode('approximate');
    expect(store.accentMode).toBe('approximate');
  });

  it('opens theory drawer with the active theory ref', () => {
    const store = useWorkspaceStore();

    store.openTheory('fr-a1-articles#definite');
    expect(store.theoryDrawerOpen).toBe(true);
    expect(store.activeTheoryRef).toBe('fr-a1-articles#definite');
  });
});
