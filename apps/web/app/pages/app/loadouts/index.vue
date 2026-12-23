<script setup lang="ts">
import type { CreateLoadoutInput, Loadout, SkillTemplate } from '@qrim/shared';
import { reactive, ref } from 'vue';
import { useLoadouts } from '~/composables/use-loadouts';

definePageMeta({
  layout: 'app',
});

const router = useRouter();
const {
  loadouts,
  dueCountsById,
  isLoading,
  isMutating,
  error,
  createLoadout,
  updateLoadout,
  deleteLoadout,
} = useLoadouts();

const modalOpen = ref(false);
const editingId = ref<string | null>(null);
const formError = ref<string | null>(null);

const form = reactive<{
  name: string;
  description: string;
  isPinned: boolean;
  maxNew: number;
  maxReviews: number;
  modes: SkillTemplate[];
}>({
  name: '',
  description: '',
  isPinned: true,
  maxNew: 20,
  maxReviews: 100,
  modes: ['receptive_recall', 'productive_typed'],
});

const MODE_OPTIONS: ReadonlyArray<{ value: SkillTemplate; label: string }> = [
  { value: 'receptive_recall', label: 'Flashcard (L2 → L1)' },
  { value: 'productive_typed', label: 'Typed (L1 → L2)' },
];

function openCreateModal(): void {
  editingId.value = null;
  form.name = '';
  form.description = '';
  form.isPinned = true;
  form.maxNew = 20;
  form.maxReviews = 100;
  form.modes = ['receptive_recall', 'productive_typed'];
  formError.value = null;
  modalOpen.value = true;
}

function openEditModal(loadout: Loadout): void {
  editingId.value = loadout.id;
  form.name = loadout.name;
  form.description = loadout.description;
  form.isPinned = loadout.isPinned;
  form.maxNew = loadout.session.maxNew;
  form.maxReviews = loadout.session.maxReviews;
  form.modes =
    loadout.session.modes.length > 0
      ? [...loadout.session.modes]
      : ['receptive_recall', 'productive_typed'];
  formError.value = null;
  modalOpen.value = true;
}

function toggleMode(mode: SkillTemplate): void {
  const idx = form.modes.indexOf(mode);
  if (idx >= 0) {
    if (form.modes.length > 1) {
      form.modes.splice(idx, 1);
    }
  } else {
    form.modes.push(mode);
  }
}

async function handleSubmit(): Promise<void> {
  formError.value = null;
  const trimmedName = form.name.trim();
  if (!trimmedName) {
    formError.value = 'Loadout name is required.';
    return;
  }

  try {
    if (editingId.value) {
      await updateLoadout(editingId.value, {
        name: trimmedName,
        description: form.description.trim(),
        isPinned: form.isPinned,
        session: {
          modes: [...form.modes],
          directions: [],
          interleaveContrasts: false,
          includeNew: form.maxNew > 0,
          maxNew: Number(form.maxNew),
          maxReviews: Number(form.maxReviews),
          desiredRetention: null,
        },
      });
    } else {
      const payload: CreateLoadoutInput = {
        name: trimmedName,
        description: form.description.trim(),
        isPinned: form.isPinned,
        isPublic: false,
        sources: { deckIds: [], smartTagIds: [], smartTagQueries: [] },
        filters: { includeFacets: [], excludeTags: [] },
        session: {
          modes: [...form.modes],
          directions: [],
          interleaveContrasts: false,
          includeNew: form.maxNew > 0,
          maxNew: Number(form.maxNew),
          maxReviews: Number(form.maxReviews),
          desiredRetention: null,
        },
      };
      await createLoadout(payload);
    }
    modalOpen.value = false;
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Failed to save loadout.';
  }
}

async function handleTogglePin(loadout: Loadout): Promise<void> {
  await updateLoadout(loadout.id, { isPinned: !loadout.isPinned });
}

async function handleDelete(loadout: Loadout): Promise<void> {
  await deleteLoadout(loadout.id);
}

function startStudy(loadoutId: string): void {
  void router.push(`/app/study/${loadoutId}`);
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Loadouts
        </h1>
        <p class="text-sm text-zinc-600 dark:text-zinc-400">
          Saved training presets combining deck sources, skill modes, and daily caps.
        </p>
      </div>
      <UButton
        type="button"
        color="primary"
        size="lg"
        class="min-h-11 font-semibold"
        @click="openCreateModal"
      >
        + New Loadout
      </UButton>
    </div>

    <UAlert v-if="error !== null" color="warning" variant="soft" :title="error.message" role="alert" />

    <div v-if="isLoading" class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div
        v-for="slot in 2"
        :key="slot"
        class="h-36 rounded-xl border border-zinc-200/80 bg-surface-card p-4 animate-pulse dark:border-zinc-800/80"
      />
    </div>

    <div
      v-else-if="loadouts.length === 0"
      class="rounded-2xl border border-dashed border-zinc-300/80 bg-surface-subtle p-8 text-center dark:border-zinc-700/80"
    >
      <p class="text-sm text-zinc-600 dark:text-zinc-400">
        No custom loadouts yet. Create one to focus on specific modes or session limits.
      </p>
    </div>

    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <article
        v-for="loadout in loadouts"
        :key="loadout.id"
        class="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs dark:border-zinc-800/80"
      >
        <div class="space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {{ loadout.name }}
              </h2>
              <p v-if="loadout.description" class="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                {{ loadout.description }}
              </p>
            </div>
            <span
              v-if="loadout.isBuiltin"
              class="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Built-in
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            <span class="rounded-full bg-zinc-100 px-2.5 py-0.5 dark:bg-zinc-800">
              Max {{ loadout.session.maxReviews }} reviews
            </span>
            <span class="rounded-full bg-zinc-100 px-2.5 py-0.5 dark:bg-zinc-800">
              Max {{ loadout.session.maxNew }} new
            </span>
            <span v-if="dueCountsById[loadout.id]" class="rounded-full bg-surface-subtle px-2.5 py-0.5">
              {{ dueCountsById[loadout.id]?.total ?? 0 }} due
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
          <div class="flex items-center gap-1">
            <UButton
              v-if="!loadout.isBuiltin"
              type="button"
              variant="ghost"
              color="neutral"
              size="sm"
              class="min-h-11"
              :disabled="isMutating"
              @click="handleTogglePin(loadout)"
            >
              {{ loadout.isPinned ? 'Unpin' : 'Pin' }}
            </UButton>
            <UButton
              v-if="!loadout.isBuiltin"
              type="button"
              variant="ghost"
              color="neutral"
              size="sm"
              class="min-h-11"
              :disabled="isMutating"
              @click="openEditModal(loadout)"
            >
              Edit
            </UButton>
            <UButton
              v-if="!loadout.isBuiltin"
              type="button"
              variant="ghost"
              color="error"
              size="sm"
              class="min-h-11"
              :disabled="isMutating"
              @click="handleDelete(loadout)"
            >
              Delete
            </UButton>
          </div>

          <UButton
            type="button"
            color="primary"
            class="min-h-11 px-4 font-semibold"
            @click="startStudy(loadout.isBuiltin ? 'today' : loadout.id)"
          >
            Study
          </UButton>
        </div>
      </article>
    </div>

    <UModal v-model:open="modalOpen" :title="editingId ? 'Edit Loadout' : 'New Loadout'">
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSubmit">
          <UAlert v-if="formError" color="error" variant="soft" :title="formError" role="alert" />

          <UFormField label="Name" name="name" required>
            <UInput v-model="form.name" type="text" placeholder="Morning French Verbs" class="w-full" size="lg" />
          </UFormField>

          <UFormField label="Description" name="description">
            <UInput v-model="form.description" type="text" placeholder="Focused recall practice" class="w-full" size="lg" />
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField label="Max New / Session" name="maxNew">
              <UInput v-model.number="form.maxNew" type="number" min="0" max="500" class="w-full" size="lg" />
            </UFormField>
            <UFormField label="Max Reviews / Session" name="maxReviews">
              <UInput v-model.number="form.maxReviews" type="number" min="1" max="1000" class="w-full" size="lg" />
            </UFormField>
          </div>

          <div class="space-y-2">
            <span class="block text-sm font-medium text-zinc-700 dark:text-zinc-200">Modes</span>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="opt in MODE_OPTIONS"
                :key="opt.value"
                type="button"
                class="min-h-11 rounded-lg border px-3 py-2 text-xs font-medium transition-colors"
                :class="
                  form.modes.includes(opt.value)
                    ? 'border-accent-primary bg-teal-50 text-accent-primary dark:bg-teal-950/50'
                    : 'border-zinc-200 bg-surface-card text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'
                "
                @click="toggleMode(opt.value)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input v-model="form.isPinned" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Pin to Today dashboard</span>
          </label>

          <div class="flex justify-end gap-2 pt-2">
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              class="min-h-11"
              @click="modalOpen = false"
            >
              Cancel
            </UButton>
            <UButton
              type="submit"
              color="primary"
              :loading="isMutating"
              class="min-h-11 px-5 font-semibold"
            >
              {{ editingId ? 'Save Changes' : 'Create Loadout' }}
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
