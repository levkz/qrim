<script setup lang="ts">
import type { Deck, UpdateDeckInput } from '@qrim/shared';
import { computed, reactive, ref } from 'vue';
import DeckImportModal from '~/components/decks/DeckImportModal.vue';
import { useDecks } from '~/composables/use-decks';
import { usePortability } from '~/composables/use-portability';

definePageMeta({
  layout: 'app',
});

const router = useRouter();
const searchQuery = ref('');
const languageFilter = ref('');

const { decks, isLoading, error, createDeck, updateDeck, deleteDeck, enrollDeck } = useDecks(
  computed(() => ({
    query: searchQuery.value.trim() || undefined,
    languageCode: languageFilter.value.trim() || undefined,
  })),
);

const { exportDeck, isExporting } = usePortability();

// Modals state
const isImportModalOpen = ref(false);
const isDeckModalOpen = ref(false);
const editingDeck = ref<Deck | null>(null);
const modalError = ref<string | null>(null);
const isSubmitting = ref(false);
const enrollNotice = ref<{ deckId: string; message: string } | null>(null);

const deckForm = reactive({
  title: '',
  description: '',
  languageCode: 'fra',
  isPublic: false,
});

function openCreateModal(): void {
  editingDeck.value = null;
  deckForm.title = '';
  deckForm.description = '';
  deckForm.languageCode = 'fra';
  deckForm.isPublic = false;
  modalError.value = null;
  isDeckModalOpen.value = true;
}

function openEditModal(deck: Deck): void {
  editingDeck.value = deck;
  deckForm.title = deck.title;
  deckForm.description = deck.description;
  deckForm.languageCode = deck.languageCode;
  deckForm.isPublic = deck.isPublic;
  modalError.value = null;
  isDeckModalOpen.value = true;
}

async function handleSaveDeck(): Promise<void> {
  modalError.value = null;
  const trimmedTitle = deckForm.title.trim();
  if (!trimmedTitle) {
    modalError.value = 'Title is required.';
    return;
  }
  const trimmedLang = deckForm.languageCode.trim();
  if (!trimmedLang) {
    modalError.value = 'Language code is required.';
    return;
  }

  isSubmitting.value = true;
  try {
    if (editingDeck.value) {
      const payload: UpdateDeckInput = {
        title: trimmedTitle,
        description: deckForm.description.trim(),
        languageCode: trimmedLang,
        isPublic: deckForm.isPublic,
      };
      await updateDeck(editingDeck.value.id, payload);
    } else {
      await createDeck({
        title: trimmedTitle,
        description: deckForm.description.trim(),
        languageCode: trimmedLang,
        isPublic: deckForm.isPublic,
      });
    }
    isDeckModalOpen.value = false;
  } catch (err) {
    modalError.value = err instanceof Error ? err.message : 'Failed to save deck.';
  } finally {
    isSubmitting.value = false;
  }
}

async function handleDeleteDeck(deck: Deck): Promise<void> {
  if (typeof window !== 'undefined' && !window.confirm(`Delete deck "${deck.title}"?`)) {
    return;
  }
  try {
    await deleteDeck(deck.id);
  } catch (err) {
    modalError.value = err instanceof Error ? err.message : 'Failed to delete deck.';
  }
}

async function handleEnrollSrs(deck: Deck): Promise<void> {
  enrollNotice.value = null;
  try {
    const res = await enrollDeck(deck.id);
    enrollNotice.value = {
      deckId: deck.id,
      message: `Enrolled ${res.createdSrsCardsCount} SRS cards (${res.totalDeckCards} deck cards total).`,
    };
  } catch (err) {
    enrollNotice.value = {
      deckId: deck.id,
      message: err instanceof Error ? err.message : 'Enrollment failed.',
    };
  }
}

function handleDeckImported(deckId: string): void {
  void router.push(`/app/decks/${deckId}`);
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Decks
        </h1>
        <p class="text-sm text-zinc-600 dark:text-zinc-400">
          Manage vocabulary decks, import CRDS YAML or CSV tables, and enroll cards in SRS.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:shrink-0">
        <UButton
          type="button"
          variant="outline"
          color="neutral"
          class="min-h-11 whitespace-nowrap shrink-0 font-medium sm:min-h-9"
          icon="i-lucide-upload"
          @click="isImportModalOpen = true"
        >
          Import (CRDS / CSV)
        </UButton>
        <UButton
          type="button"
          color="primary"
          class="min-h-11 whitespace-nowrap shrink-0 font-semibold sm:min-h-9"
          icon="i-lucide-plus"
          @click="openCreateModal"
        >
          New Deck
        </UButton>
      </div>
    </div>

    <!-- Filter toolbar -->
    <div class="flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-surface-card p-3 shadow-xs sm:flex-row sm:items-center dark:border-zinc-800/80">
      <div class="relative flex-1">
        <UInput
          v-model="searchQuery"
          icon="i-lucide-search"
          placeholder="Search decks by title or description..."
          class="w-full min-h-11 text-sm"
        />
      </div>
      <div class="w-full sm:w-44">
        <UInput
          v-model="languageFilter"
          icon="i-lucide-globe"
          placeholder="Lang (e.g. fra)"
          class="w-full min-h-11 text-sm"
        />
      </div>
    </div>

    <UAlert v-if="error" color="warning" variant="soft" :title="error.message" role="alert" />

    <!-- Loading Skeletons -->
    <div v-if="isLoading" class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div
        v-for="slot in 4"
        :key="slot"
        class="h-32 rounded-xl border border-zinc-200/80 bg-surface-card p-4 animate-pulse dark:border-zinc-800/80"
      />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="decks.length === 0"
      class="rounded-2xl border border-dashed border-zinc-300/80 bg-surface-subtle p-10 text-center dark:border-zinc-700/80"
    >
      <div class="mx-auto flex size-12 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800">
        <UIcon name="i-lucide-layers" class="size-6 text-zinc-500" />
      </div>
      <h3 class="mt-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        No decks found
      </h3>
      <p class="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
        Get started by creating your first vocabulary deck or importing an existing file.
      </p>
      <div class="mt-5 flex flex-wrap justify-center gap-3">
        <UButton
          type="button"
          variant="outline"
          color="neutral"
          class="min-h-11 whitespace-nowrap shrink-0 font-medium sm:min-h-9"
          @click="isImportModalOpen = true"
        >
          Import Deck
        </UButton>
        <UButton
          type="button"
          color="primary"
          class="min-h-11 whitespace-nowrap shrink-0 font-semibold sm:min-h-9"
          @click="openCreateModal"
        >
          New Deck
        </UButton>
      </div>
    </div>

    <!-- Deck Cards & Table -->
    <div v-else class="space-y-4">
      <!-- Mobile View (< 768px): Stacked Touch Cards -->
      <div class="grid grid-cols-1 gap-3 md:hidden">
        <article
          v-for="deck in decks"
          :key="deck.id"
          class="flex flex-col justify-between rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80"
        >
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <NuxtLink
                :to="`/app/decks/${deck.id}`"
                class="min-w-0 break-words font-semibold text-zinc-900 hover:text-accent-primary dark:text-zinc-100"
              >
                {{ deck.title }}
              </NuxtLink>
              <span class="shrink-0 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-mono font-medium text-zinc-600 uppercase dark:bg-zinc-800 dark:text-zinc-300">
                {{ deck.languageCode }}
              </span>
            </div>
            <p v-if="deck.description" class="text-xs text-zinc-600 line-clamp-2 dark:text-zinc-400">
              {{ deck.description }}
            </p>

            <div v-if="enrollNotice && enrollNotice.deckId === deck.id" class="text-xs text-teal-600 dark:text-teal-400">
              {{ enrollNotice.message }}
            </div>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800/70">
            <div class="flex items-center gap-1">
              <UButton
                type="button"
                variant="ghost"
                color="neutral"
                size="sm"
                class="min-h-11 px-2 text-xs"
                @click="openEditModal(deck)"
              >
                Edit
              </UButton>
              <UButton
                type="button"
                variant="ghost"
                color="neutral"
                size="sm"
                class="min-h-11 px-2 text-xs"
                :loading="isExporting"
                @click="exportDeck(deck.id, 'csv', deck.title)"
              >
                Export CSV
              </UButton>
              <UButton
                type="button"
                variant="ghost"
                color="error"
                size="sm"
                class="min-h-11 px-2 text-xs"
                @click="handleDeleteDeck(deck)"
              >
                Delete
              </UButton>
            </div>

            <div class="flex items-center gap-2">
              <UButton
                type="button"
                variant="soft"
                color="primary"
                size="sm"
                class="min-h-11 whitespace-nowrap shrink-0 px-3 text-xs font-medium"
                @click="handleEnrollSrs(deck)"
              >
                Enroll SRS
              </UButton>
              <UButton
                :to="`/app/decks/${deck.id}`"
                color="primary"
                size="sm"
                class="min-h-11 whitespace-nowrap shrink-0 px-3 text-xs font-semibold"
              >
                Open
              </UButton>
            </div>
          </div>
        </article>
      </div>

      <!-- Desktop View (>= 768px): Structured Table -->
      <div class="hidden overflow-x-auto rounded-xl border border-zinc-200/80 bg-surface-card shadow-xs md:block dark:border-zinc-800/80">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-zinc-200 bg-surface-subtle text-xs font-semibold uppercase text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            <tr>
              <th scope="col" class="min-w-56 px-5 py-3.5">Deck</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3.5">Language</th>
              <th scope="col" class="whitespace-nowrap px-3 py-3.5">Visibility</th>
              <th scope="col" class="whitespace-nowrap px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            <tr
              v-for="deck in decks"
              :key="deck.id"
              class="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors"
            >
              <td class="min-w-56 px-5 py-3.5">
                <NuxtLink
                  :to="`/app/decks/${deck.id}`"
                  class="font-semibold text-zinc-900 hover:text-accent-primary dark:text-zinc-100"
                >
                  {{ deck.title }}
                </NuxtLink>
                <p v-if="deck.description" class="text-xs text-zinc-500 line-clamp-1 dark:text-zinc-400">
                  {{ deck.description }}
                </p>
                <span v-if="enrollNotice && enrollNotice.deckId === deck.id" class="block text-xs text-teal-600 dark:text-teal-400">
                  {{ enrollNotice.message }}
                </span>
              </td>
              <td class="whitespace-nowrap px-3 py-3.5">
                <span class="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-mono font-medium text-zinc-700 uppercase dark:bg-zinc-800 dark:text-zinc-300">
                  {{ deck.languageCode }}
                </span>
              </td>
              <td class="whitespace-nowrap px-3 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span v-if="deck.isPublic" class="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                  Public
                </span>
                <span v-else class="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  Private
                </span>
              </td>
              <td class="whitespace-nowrap px-5 py-3.5 text-right">
                <div class="flex items-center justify-end gap-1.5 whitespace-nowrap">
                  <UButton
                    type="button"
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    class="shrink-0"
                    icon="i-lucide-download"
                    title="Export CSV"
                    :loading="isExporting"
                    @click="exportDeck(deck.id, 'csv', deck.title)"
                  />
                  <UButton
                    type="button"
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    class="shrink-0"
                    icon="i-lucide-file-code"
                    title="Export JSON"
                    :loading="isExporting"
                    @click="exportDeck(deck.id, 'json', deck.title)"
                  />
                  <UButton
                    type="button"
                    variant="soft"
                    color="primary"
                    size="xs"
                    class="whitespace-nowrap shrink-0"
                    @click="handleEnrollSrs(deck)"
                  >
                    Sync SRS
                  </UButton>
                  <UButton
                    type="button"
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    class="shrink-0"
                    icon="i-lucide-pencil"
                    title="Edit"
                    @click="openEditModal(deck)"
                  />
                  <UButton
                    type="button"
                    variant="ghost"
                    color="error"
                    size="xs"
                    class="shrink-0"
                    icon="i-lucide-trash-2"
                    title="Delete"
                    @click="handleDeleteDeck(deck)"
                  />
                  <UButton
                    :to="`/app/decks/${deck.id}`"
                    color="primary"
                    size="xs"
                    class="whitespace-nowrap shrink-0 font-semibold"
                  >
                    Open
                  </UButton>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create / Edit Deck Modal -->
    <UModal
      :open="isDeckModalOpen"
      :title="editingDeck ? 'Edit Deck' : 'New Deck'"
      @update:open="isDeckModalOpen = $event"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSaveDeck">
          <UAlert v-if="modalError" color="error" variant="soft" :title="modalError" role="alert" />

          <UFormField label="Title" name="title" required>
            <UInput
              v-model="deckForm.title"
              type="text"
              placeholder="e.g. French A1 Core Verbs"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Language Code" name="languageCode" required>
            <UInput
              v-model="deckForm.languageCode"
              type="text"
              placeholder="fra"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Description" name="description">
            <UInput
              v-model="deckForm.description"
              type="text"
              placeholder="Essential beginner vocabulary"
              class="w-full min-h-11"
            />
          </UFormField>

          <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input v-model="deckForm.isPublic" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Make this deck public</span>
          </label>

          <div class="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              class="min-h-11"
              @click="isDeckModalOpen = false"
            >
              Cancel
            </UButton>
            <UButton
              type="submit"
              color="primary"
              class="min-h-11 px-5 font-semibold"
              :loading="isSubmitting"
            >
              Save
            </UButton>
          </div>
        </form>
      </template>
    </UModal>

    <!-- Import Modal -->
    <DeckImportModal
      :open="isImportModalOpen"
      @update:open="isImportModalOpen = $event"
      @imported="handleDeckImported"
    />
  </div>
</template>
