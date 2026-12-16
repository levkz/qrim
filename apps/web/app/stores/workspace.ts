import { defineStore } from 'pinia';
import { type Ref, ref } from 'vue';

export type WorkspaceStore = {
  composeEnabled: Ref<boolean>;
  theoryDrawerOpen: Ref<boolean>;
  activeTheoryRef: Ref<string | null>;
  toggleCompose: () => void;
  openTheory: (refId: string) => void;
};

/**
 * UI-only workspace state store. Never stores fetched server entities.
 */
export const useWorkspaceStore = defineStore('workspace', (): WorkspaceStore => {
  const composeEnabled = ref(true);
  const theoryDrawerOpen = ref(false);
  const activeTheoryRef = ref<string | null>(null);

  function toggleCompose(): void {
    composeEnabled.value = !composeEnabled.value;
  }

  function openTheory(refId: string): void {
    activeTheoryRef.value = refId;
    theoryDrawerOpen.value = true;
  }

  return {
    composeEnabled,
    theoryDrawerOpen,
    activeTheoryRef,
    toggleCompose,
    openTheory,
  };
});
