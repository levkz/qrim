<script setup lang="ts">
import type { FacetAggregate, SmartTag } from '@qrim/shared';
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    facets?: ReadonlyArray<FacetAggregate>;
    smartTags?: ReadonlyArray<SmartTag>;
    selectedFacet?: string | null;
    selectedSmartTagId?: string | null;
    searchQuery?: string;
  }>(),
  {
    facets: () => [],
    smartTags: () => [],
    selectedFacet: null,
    selectedSmartTagId: null,
    searchQuery: '',
  },
);

const emit = defineEmits<{
  'update:selectedFacet': [facet: string | undefined];
  'update:selectedSmartTagId': [id: string | undefined];
  'update:searchQuery': [query: string];
}>();

const hasActiveFilters = computed(
  () =>
    Boolean(props.selectedFacet) || Boolean(props.selectedSmartTagId) || Boolean(props.searchQuery),
);

function toggleFacet(facet: string): void {
  if (props.selectedFacet === facet) {
    emit('update:selectedFacet', undefined);
  } else {
    emit('update:selectedFacet', facet);
    // Clearing smart tag if facet is explicitly picked
    emit('update:selectedSmartTagId', undefined);
  }
}

function handleSmartTagChange(smartTagId: string | undefined): void {
  emit('update:selectedSmartTagId', smartTagId);
  if (smartTagId) {
    emit('update:selectedFacet', undefined);
  }
}

function clearAllFilters(): void {
  emit('update:selectedFacet', undefined);
  emit('update:selectedSmartTagId', undefined);
  emit('update:searchQuery', '');
}
</script>

<template>
  <div class="space-y-3 rounded-xl border border-zinc-200/80 bg-surface-card p-3 shadow-xs dark:border-zinc-800/80">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <!-- Search Input -->
      <div class="relative flex-1">
        <UInput
          :model-value="props.searchQuery"
          icon="i-lucide-search"
          placeholder="Filter cards..."
          class="w-full min-h-11 text-sm"
          @update:model-value="emit('update:searchQuery', String($event))"
        />
      </div>

      <!-- Smart Tag Quick Select (if any) -->
      <div v-if="props.smartTags.length > 0" class="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
        <span class="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Smart Tags:
        </span>
        <button
          v-for="st in props.smartTags"
          :key="st.id"
          type="button"
          :class="[
            'inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium transition-colors sm:min-h-8',
            props.selectedSmartTagId === st.id
              ? 'bg-accent-primary text-white shadow-xs'
              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700',
          ]"
          @click="handleSmartTagChange(props.selectedSmartTagId === st.id ? undefined : st.id)"
        >
          {{ st.name }}
        </button>
      </div>

      <!-- Reset Filter Button -->
      <UButton
        v-if="hasActiveFilters"
        type="button"
        variant="ghost"
        color="neutral"
        size="sm"
        class="min-h-11 shrink-0 text-xs sm:min-h-8"
        icon="i-lucide-x"
        @click="clearAllFilters"
      >
        Reset
      </UButton>
    </div>

    <!-- Facet Pills Bar -->
    <div v-if="props.facets.length > 0" class="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800/70">
      <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-1">
        Facets:
      </span>
      <button
        v-for="item in props.facets"
        :key="`${item.facetKey}:${item.facetValue}`"
        type="button"
        :class="[
          'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors sm:min-h-7',
          props.selectedFacet === `${item.facetKey}:${item.facetValue}`
            ? 'bg-accent-primary text-white'
            : 'bg-surface-subtle text-zinc-700 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-700',
        ]"
        @click="toggleFacet(`${item.facetKey}:${item.facetValue}`)"
      >
        <span>{{ item.facetKey }}:{{ item.facetValue }}</span>
        <span
          :class="[
            'rounded-full px-1.5 py-0.2 text-[10px] font-semibold',
            props.selectedFacet === `${item.facetKey}:${item.facetValue}`
              ? 'bg-white/20 text-white'
              : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300',
          ]"
        >
          {{ item.cardCount }}
        </span>
      </button>
    </div>
  </div>
</template>
