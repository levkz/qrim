import type { AccentGradingMode } from '@qrim/shared';
import { defineStore } from 'pinia';
import { type Ref, ref } from 'vue';

export type WorkspaceStore = {
  composeEnabled: Ref<boolean>;
  accentMode: Ref<AccentGradingMode>;
  theoryDrawerOpen: Ref<boolean>;
  activeTheoryRef: Ref<string | null>;
  toggleCompose: () => void;
  setAccentMode: (mode: AccentGradingMode) => void;
  openTheory: (refId: string) => void;
};

/**
 * UI-only workspace state store. Never stores fetched server entities.
 */
export const useWorkspaceStore = defineStore('workspace', (): WorkspaceStore => {
  const composeEnabled = ref(true);
  const accentMode = ref<AccentGradingMode>('approximate');
  const theoryDrawerOpen = ref(false);
  const activeTheoryRef = ref<string | null>(null);

  function toggleCompose(): void {
    composeEnabled.value = !composeEnabled.value;
  }

  function setAccentMode(mode: AccentGradingMode): void {
    accentMode.value = mode;
  }

  function openTheory(refId: string): void {
    activeTheoryRef.value = refId;
    theoryDrawerOpen.value = true;
  }

  return {
    composeEnabled,
    accentMode,
    theoryDrawerOpen,
    activeTheoryRef,
    toggleCompose,
    setAccentMode,
    openTheory,
  };
});
