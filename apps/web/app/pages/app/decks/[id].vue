<script setup lang="ts">
import type {
  CreateDeckCardInput,
  DeckCard,
  UpdateDeckCardInput,
  UpdateDeckInput,
} from '@qrim/shared';
import { computed, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import FacetFilterBar from '~/components/decks/FacetFilterBar.vue';
import { useDeckCards, useDeckDetail } from '~/composables/use-decks';
import { usePortability } from '~/composables/use-portability';
import { useSmartTags } from '~/composables/use-smart-tags';

definePageMeta({
  layout: 'app',
});

const route = useRoute();
const deckId = computed(() => String(route.params.id || ''));

const {
  deck,
  isLoading: isDeckLoading,
  error: deckError,
  updateDeck,
  enrollDeck,
} = useDeckDetail(deckId);
const { smartTags } = useSmartTags();
const { exportDeck, isExporting } = usePortability();

// Filter states
const selectedFacet = ref<string | undefined>(undefined);
const selectedSmartTagId = ref<string | undefined>(undefined);
const searchQuery = ref('');

const cardFilters = computed(() => ({
  facet: selectedFacet.value,
  smartTagId: selectedSmartTagId.value,
}));

const {
  cards,
  isLoading: areCardsLoading,
  error: cardsError,
  addCard,
  updateCard,
  deleteCard,
} = useDeckCards(deckId, cardFilters);

// Filter cards in-memory if user typed a search query
const filteredCards = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return cards.value;
  return cards.value.filter(
    (c) =>
      c.front.toLowerCase().includes(query) ||
      c.back.toLowerCase().includes(query) ||
      c.acceptedAnswers.some((a) => a.toLowerCase().includes(query)),
  );
});

// Notifications
const enrollNotice = ref<string | null>(null);

// Card Modal State
const isCardModalOpen = ref(false);
const editingCard = ref<DeckCard | null>(null);
const cardModalError = ref<string | null>(null);
const isCardSubmitting = ref(false);

const cardForm = reactive({
  front: '',
  back: '',
  acceptedAnswers: '',
  topics: '',
  grammar: '',
  userTags: '',
  enrollSrs: true,
});

// Deck Edit Modal State
const isDeckModalOpen = ref(false);
const deckModalError = ref<string | null>(null);
const isDeckSubmitting = ref(false);
const deckForm = reactive({
  title: '',
  description: '',
  languageCode: '',
  isPublic: false,
});

function openAddCardModal(): void {
  editingCard.value = null;
  cardForm.front = '';
  cardForm.back = '';
  cardForm.acceptedAnswers = '';
  cardForm.topics = '';
  cardForm.grammar = '';
  cardForm.userTags = '';
  cardForm.enrollSrs = true;
  cardModalError.value = null;
  isCardModalOpen.value = true;
}

function openEditCardModal(card: DeckCard): void {
  editingCard.value = card;
  cardForm.front = card.front;
  cardForm.back = card.back;
  cardForm.acceptedAnswers = card.acceptedAnswers.join(', ');
  cardForm.topics = (card.facets.topics ?? []).join(', ');
  cardForm.grammar = (card.facets.grammar ?? []).join(', ');
  cardForm.userTags = (card.facets.userTags ?? []).join(', ');
  cardForm.enrollSrs = true;
  cardModalError.value = null;
  isCardModalOpen.value = true;
}

function splitCommaList(str: string): string[] {
  return str
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function handleSaveCard(): Promise<void> {
  cardModalError.value = null;
  const front = cardForm.front.trim();
  const back = cardForm.back.trim();
  if (!front || !back) {
    cardModalError.value = 'Front and back are both required.';
    return;
  }

  const acceptedAnswers = splitCommaList(cardForm.acceptedAnswers);
  const facets = {
    topics: splitCommaList(cardForm.topics),
    grammar: splitCommaList(cardForm.grammar),
    userTags: splitCommaList(cardForm.userTags),
  };

  isCardSubmitting.value = true;
  try {
    if (editingCard.value) {
      const payload: UpdateDeckCardInput = {
        front,
        back,
        acceptedAnswers,
        facets,
      };
      await updateCard(editingCard.value.id, payload);
    } else {
      const payload: CreateDeckCardInput = {
        front,
        back,
        acceptedAnswers,
        facets,
        enrollSrs: cardForm.enrollSrs,
      };
      await addCard(payload);
    }
    isCardModalOpen.value = false;
  } catch (err) {
    cardModalError.value = err instanceof Error ? err.message : 'Failed to save card.';
  } finally {
    isCardSubmitting.value = false;
  }
}

async function handleDeleteCard(card: DeckCard): Promise<void> {
  if (typeof window !== 'undefined' && !window.confirm(`Delete card "${card.front}"?`)) {
    return;
  }
  try {
    await deleteCard(card.id);
  } catch (err) {
    cardModalError.value = err instanceof Error ? err.message : 'Failed to delete card.';
  }
}

function openEditDeckModal(): void {
  if (!deck.value) return;
  deckForm.title = deck.value.title;
  deckForm.description = deck.value.description;
  deckForm.languageCode = deck.value.languageCode;
  deckForm.isPublic = deck.value.isPublic;
  deckModalError.value = null;
  isDeckModalOpen.value = true;
}

async function handleSaveDeck(): Promise<void> {
  if (!deck.value) return;
  deckModalError.value = null;
  const title = deckForm.title.trim();
  if (!title) {
    deckModalError.value = 'Title is required.';
    return;
  }

  isDeckSubmitting.value = true;
  try {
    const payload: UpdateDeckInput = {
      title,
      description: deckForm.description.trim(),
      languageCode: deckForm.languageCode.trim() || undefined,
      isPublic: deckForm.isPublic,
    };
    await updateDeck(payload);
    isDeckModalOpen.value = false;
  } catch (err) {
    deckModalError.value = err instanceof Error ? err.message : 'Failed to update deck.';
  } finally {
    isDeckSubmitting.value = false;
  }
}

async function handleEnrollSrs(): Promise<void> {
  if (!deck.value) return;
  enrollNotice.value = null;
  try {
    const res = await enrollDeck();
    enrollNotice.value = `Enrolled ${res.createdSrsCardsCount} SRS cards (${res.totalDeckCards} total).`;
  } catch (err) {
    enrollNotice.value = err instanceof Error ? err.message : 'Enrollment failed.';
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Top Back Affordance -->
    <div>
      <NuxtLink
        to="/app/decks"
        class="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-accent-primary dark:text-zinc-400 dark:hover:text-zinc-200"
      >
        <UIcon name="i-lucide-arrow-left" class="size-4" />
        Back to Decks
      </NuxtLink>
    </div>

    <UAlert v-if="deckError" color="error" variant="soft" :title="deckError.message" role="alert" />

    <!-- Deck Details Skeleton -->
    <div v-if="isDeckLoading" class="h-40 rounded-xl border border-zinc-200/80 bg-surface-card p-6 animate-pulse dark:border-zinc-800/80" />

    <!-- Deck Header Card -->
    <div
      v-else-if="deck"
      class="rounded-xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs dark:border-zinc-800/80"
    >
      <div class="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              {{ deck.title }}
            </h1>
            <span class="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-mono font-medium text-zinc-700 uppercase dark:bg-zinc-800 dark:text-zinc-300">
              {{ deck.languageCode }}
            </span>
            <span v-if="deck.isPublic" class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              Public
            </span>
            <span v-else class="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              Private
            </span>
          </div>

          <p v-if="deck.description" class="text-sm text-zinc-600 dark:text-zinc-400">
            {{ deck.description }}
          </p>

          <div class="flex items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
            <span class="font-medium text-zinc-900 dark:text-zinc-100">{{ deck.cardCount }}</span> cards total
            <span v-if="enrollNotice" class="font-medium text-teal-600 dark:text-teal-400">
              • {{ enrollNotice }}
            </span>
          </div>
        </div>

        <!-- Header Actions -->
        <div class="flex flex-wrap items-center gap-2">
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            size="sm"
            class="min-h-11 font-medium sm:min-h-9"
            icon="i-lucide-pencil"
            @click="openEditDeckModal"
          >
            Edit
          </UButton>
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            size="sm"
            class="min-h-11 font-medium sm:min-h-9"
            icon="i-lucide-download"
            :loading="isExporting"
            @click="exportDeck(deck.id, 'csv', deck.title)"
          >
            Export CSV
          </UButton>
          <UButton
            type="button"
            variant="outline"
            color="neutral"
            size="sm"
            class="min-h-11 font-medium sm:min-h-9"
            icon="i-lucide-file-code"
            :loading="isExporting"
            @click="exportDeck(deck.id, 'json', deck.title)"
          >
            Export JSON
          </UButton>
          <UButton
            type="button"
            variant="soft"
            color="primary"
            size="sm"
            class="min-h-11 font-semibold sm:min-h-9"
            icon="i-lucide-refresh-cw"
            @click="handleEnrollSrs"
          >
            Sync SRS
          </UButton>
          <UButton
            type="button"
            color="primary"
            size="sm"
            class="min-h-11 font-semibold sm:min-h-9"
            icon="i-lucide-plus"
            @click="openAddCardModal"
          >
            Add Card
          </UButton>
        </div>
      </div>
    </div>

    <!-- Facet Filter Bar -->
    <FacetFilterBar
      :facets="deck?.facets ?? []"
      :smart-tags="smartTags"
      :selected-facet="selectedFacet"
      :selected-smart-tag-id="selectedSmartTagId"
      :search-query="searchQuery"
      @update:selected-facet="selectedFacet = $event"
      @update:selected-smart-tag-id="selectedSmartTagId = $event"
      @update:search-query="searchQuery = $event"
    />

    <UAlert v-if="cardsError" color="warning" variant="soft" :title="cardsError.message" role="alert" />

    <!-- Cards Loading Skeleton -->
    <div v-if="areCardsLoading" class="space-y-3">
      <div
        v-for="slot in 3"
        :key="slot"
        class="h-20 rounded-xl border border-zinc-200/80 bg-surface-card p-4 animate-pulse dark:border-zinc-800/80"
      />
    </div>

    <!-- Empty Cards State -->
    <div
      v-else-if="filteredCards.length === 0"
      class="rounded-xl border border-dashed border-zinc-300/80 bg-surface-subtle p-8 text-center dark:border-zinc-700/80"
    >
      <p class="text-sm text-zinc-600 dark:text-zinc-400">
        {{
          cards.length === 0
            ? 'This deck has no cards yet. Add your first card to begin.'
            : 'No cards match the active filters or search query.'
        }}
      </p>
      <div v-if="cards.length === 0" class="mt-4">
        <UButton
          type="button"
          color="primary"
          class="min-h-11 font-semibold sm:min-h-9"
          icon="i-lucide-plus"
          @click="openAddCardModal"
        >
          Add First Card
        </UButton>
      </div>
    </div>

    <!-- Responsive Cards View -->
    <div v-else class="space-y-4">
      <!-- Mobile View (< 768px): Stacked Touch Cards -->
      <div class="grid grid-cols-1 gap-3 md:hidden">
        <article
          v-for="card in filteredCards"
          :key="card.id"
          class="rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80"
        >
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <span class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {{ card.front }}
              </span>
              <span class="text-xs text-zinc-500">
                #{{ card.position + 1 }}
              </span>
            </div>

            <p class="text-sm text-zinc-700 dark:text-zinc-300">
              {{ card.back }}
            </p>

            <div v-if="card.acceptedAnswers.length > 0" class="text-xs text-zinc-500">
              <span class="font-medium">Also accepted:</span> {{ card.acceptedAnswers.join(', ') }}
            </div>

            <!-- Facet chips -->
            <div
              v-if="
                (card.facets.topics?.length ?? 0) > 0 ||
                (card.facets.grammar?.length ?? 0) > 0 ||
                (card.facets.userTags?.length ?? 0) > 0
              "
              class="flex flex-wrap gap-1 pt-1"
            >
              <span
                v-for="t in card.facets.topics"
                :key="t"
                class="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
              >
                topic:{{ t }}
              </span>
              <span
                v-for="g in card.facets.grammar"
                :key="g"
                class="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              >
                grammar:{{ g }}
              </span>
              <span
                v-for="u in card.facets.userTags"
                :key="u"
                class="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
              >
                #{{ u }}
              </span>
            </div>
          </div>

          <div class="mt-3 flex items-center justify-end gap-1 border-t border-zinc-100 pt-2 dark:border-zinc-800/70">
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              size="sm"
              class="min-h-11 px-3 text-xs"
              @click="openEditCardModal(card)"
            >
              Edit
            </UButton>
            <UButton
              type="button"
              variant="ghost"
              color="error"
              size="sm"
              class="min-h-11 px-3 text-xs"
              @click="handleDeleteCard(card)"
            >
              Delete
            </UButton>
          </div>
        </article>
      </div>

      <!-- Desktop View (>= 768px): Structured Table -->
      <div class="hidden overflow-hidden rounded-xl border border-zinc-200/80 bg-surface-card shadow-xs md:block dark:border-zinc-800/80">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-zinc-200 bg-surface-subtle text-xs font-semibold uppercase text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            <tr>
              <th scope="col" class="px-5 py-3.5">Front (Target)</th>
              <th scope="col" class="px-5 py-3.5">Back (Meaning)</th>
              <th scope="col" class="px-4 py-3.5">Accepted Answers</th>
              <th scope="col" class="px-4 py-3.5">Facets</th>
              <th scope="col" class="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            <tr
              v-for="card in filteredCards"
              :key="card.id"
              class="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30 transition-colors"
            >
              <td class="px-5 py-3.5 font-semibold text-zinc-900 dark:text-zinc-100">
                {{ card.front }}
              </td>
              <td class="px-5 py-3.5 text-zinc-700 dark:text-zinc-300">
                {{ card.back }}
              </td>
              <td class="px-4 py-3.5 text-xs text-zinc-500 dark:text-zinc-400">
                <span v-if="card.acceptedAnswers.length > 0">
                  {{ card.acceptedAnswers.join(', ') }}
                </span>
                <span v-else class="text-zinc-400">—</span>
              </td>
              <td class="px-4 py-3.5">
                <div class="flex flex-wrap gap-1">
                  <span
                    v-for="t in card.facets.topics"
                    :key="t"
                    class="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300"
                  >
                    topic:{{ t }}
                  </span>
                  <span
                    v-for="g in card.facets.grammar"
                    :key="g"
                    class="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    grammar:{{ g }}
                  </span>
                  <span
                    v-for="u in card.facets.userTags"
                    :key="u"
                    class="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    #{{ u }}
                  </span>
                </div>
              </td>
              <td class="px-5 py-3.5 text-right">
                <div class="flex items-center justify-end gap-1">
                  <UButton
                    type="button"
                    variant="ghost"
                    color="neutral"
                    size="xs"
                    icon="i-lucide-pencil"
                    title="Edit"
                    @click="openEditCardModal(card)"
                  />
                  <UButton
                    type="button"
                    variant="ghost"
                    color="error"
                    size="xs"
                    icon="i-lucide-trash-2"
                    title="Delete"
                    @click="handleDeleteCard(card)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create / Edit Card Modal -->
    <UModal
      :open="isCardModalOpen"
      :title="editingCard ? 'Edit Card' : 'New Card'"
      @update:open="isCardModalOpen = $event"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSaveCard">
          <UAlert v-if="cardModalError" color="error" variant="soft" :title="cardModalError" role="alert" />

          <UFormField label="Front (Target prompt / word)" name="front" required>
            <UInput
              v-model="cardForm.front"
              type="text"
              placeholder="e.g. bonjour"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Back (Native meaning / translation)" name="back" required>
            <UInput
              v-model="cardForm.back"
              type="text"
              placeholder="e.g. hello, good morning"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Accepted Answers (comma-separated synonyms)" name="acceptedAnswers">
            <UInput
              v-model="cardForm.acceptedAnswers"
              type="text"
              placeholder="hi, good day"
              class="w-full min-h-11"
            />
          </UFormField>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <UFormField label="Topics (comma-separated)" name="topics">
              <UInput
                v-model="cardForm.topics"
                type="text"
                placeholder="greetings, travel"
                class="w-full min-h-11"
              />
            </UFormField>

            <UFormField label="Grammar Tags" name="grammar">
              <UInput
                v-model="cardForm.grammar"
                type="text"
                placeholder="noun, verb_er"
                class="w-full min-h-11"
              />
            </UFormField>

            <UFormField label="User Tags" name="userTags">
              <UInput
                v-model="cardForm.userTags"
                type="text"
                placeholder="unit1, priority"
                class="w-full min-h-11"
              />
            </UFormField>
          </div>

          <label
            v-if="!editingCard"
            class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 sm:min-h-7"
          >
            <input v-model="cardForm.enrollSrs" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Enroll card immediately in SRS training queue</span>
          </label>

          <div class="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              class="min-h-11"
              @click="isCardModalOpen = false"
            >
              Cancel
            </UButton>
            <UButton
              type="submit"
              color="primary"
              class="min-h-11 px-5 font-semibold"
              :loading="isCardSubmitting"
            >
              Save
            </UButton>
          </div>
        </form>
      </template>
    </UModal>

    <!-- Edit Deck Modal -->
    <UModal
      :open="isDeckModalOpen"
      title="Edit Deck"
      @update:open="isDeckModalOpen = $event"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="handleSaveDeck">
          <UAlert v-if="deckModalError" color="error" variant="soft" :title="deckModalError" role="alert" />

          <UFormField label="Title" name="title" required>
            <UInput
              v-model="deckForm.title"
              type="text"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Language Code" name="languageCode">
            <UInput
              v-model="deckForm.languageCode"
              type="text"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Description" name="description">
            <UInput
              v-model="deckForm.description"
              type="text"
              class="w-full min-h-11"
            />
          </UFormField>

          <label class="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 sm:min-h-7">
            <input v-model="deckForm.isPublic" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Public deck</span>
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
              :loading="isDeckSubmitting"
            >
              Update
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
