<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { useDecks } from '~/composables/use-decks';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [open: boolean];
  imported: [deckId: string];
}>();

const { importCrdsDeck, importCsvDeck } = useDecks();

const format = ref<'crds' | 'csv'>('crds');
const isSubmitting = ref(false);
const errorMessage = ref<string | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

const form = reactive({
  content: '',
  title: '',
  languageCode: 'fra',
  isPublic: false,
  enrollSrs: true,
  hasHeader: true,
  expandVariants: true,
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      errorMessage.value = null;
    }
  },
);

function handleFileButtonClick(): void {
  fileInput.value?.click();
}

async function handleFileChange(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  const fileName = file.name.toLowerCase();
  if (fileName.endsWith('.csv')) {
    format.value = 'csv';
  } else if (fileName.endsWith('.yaml') || fileName.endsWith('.yml')) {
    format.value = 'crds';
  }

  if (!form.title) {
    const rawName = file.name.replace(/\.[^/.]+$/, '');
    form.title = rawName.replace(/[-_]+/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  }

  try {
    form.content = await file.text();
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to read file.';
  } finally {
    target.value = '';
  }
}

async function handleSubmit(): Promise<void> {
  errorMessage.value = null;
  const content = form.content.trim();
  if (!content) {
    errorMessage.value = 'Please enter or upload deck content.';
    return;
  }

  isSubmitting.value = true;
  try {
    if (format.value === 'crds') {
      const response = await importCrdsDeck({
        yaml: content,
        title: form.title.trim() || undefined,
        languageCode: form.languageCode.trim() || undefined,
        isPublic: form.isPublic,
        enrollSrs: form.enrollSrs,
      });
      emit('imported', response.deck.id);
      emit('update:open', false);
    } else {
      const trimmedTitle = form.title.trim();
      if (!trimmedTitle) {
        errorMessage.value = 'Title is required for CSV import.';
        isSubmitting.value = false;
        return;
      }
      const trimmedLang = form.languageCode.trim();
      if (!trimmedLang) {
        errorMessage.value = 'Language code is required for CSV import.';
        isSubmitting.value = false;
        return;
      }

      const response = await importCsvDeck({
        csv: content,
        title: trimmedTitle,
        languageCode: trimmedLang,
        isPublic: form.isPublic,
        hasHeader: form.hasHeader,
        expandVariants: form.expandVariants,
        enrollSrs: form.enrollSrs,
      });
      emit('imported', response.deck.id);
      emit('update:open', false);
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Import failed.';
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <UModal
    :open="props.open"
    title="Import Deck"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <form class="space-y-4" @submit.prevent="handleSubmit">
        <UAlert v-if="errorMessage" color="error" variant="soft" :title="errorMessage" role="alert" />

        <!-- Format Switcher -->
        <div class="flex rounded-lg border border-zinc-200 p-1 dark:border-zinc-800">
          <button
            type="button"
            :class="[
              'flex-1 min-h-11 rounded-md text-xs font-semibold transition-colors sm:min-h-9',
              format === 'crds'
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
            ]"
            @click="format = 'crds'"
          >
            CRDS (YAML)
          </button>
          <button
            type="button"
            :class="[
              'flex-1 min-h-11 rounded-md text-xs font-semibold transition-colors sm:min-h-9',
              format === 'csv'
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
            ]"
            @click="format = 'csv'"
          >
            CSV (Spreadsheet)
          </button>
        </div>

        <!-- Optional or Required Metadata -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UFormField :label="format === 'csv' ? 'Title (Required)' : 'Title (Optional)'" name="title">
            <UInput
              v-model="form.title"
              type="text"
              placeholder="e.g. French A1 Travel Vocabulary"
              class="w-full min-h-11"
            />
          </UFormField>

          <UFormField label="Language Code" name="languageCode">
            <UInput
              v-model="form.languageCode"
              type="text"
              placeholder="e.g. fra, deu, jpn"
              class="w-full min-h-11"
            />
          </UFormField>
        </div>

        <!-- CSV specific options -->
        <div v-if="format === 'csv'" class="flex flex-wrap gap-4 text-xs text-zinc-700 dark:text-zinc-300">
          <label class="flex min-h-11 cursor-pointer items-center gap-2 sm:min-h-7">
            <input v-model="form.hasHeader" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Has Header Row</span>
          </label>
          <label class="flex min-h-11 cursor-pointer items-center gap-2 sm:min-h-7">
            <input v-model="form.expandVariants" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Expand Variants (e.g. petit(e))</span>
          </label>
        </div>

        <!-- Common options -->
        <div class="flex flex-wrap gap-4 text-xs text-zinc-700 dark:text-zinc-300">
          <label class="flex min-h-11 cursor-pointer items-center gap-2 sm:min-h-7">
            <input v-model="form.enrollSrs" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Auto-enroll cards in SRS study queue</span>
          </label>
          <label class="flex min-h-11 cursor-pointer items-center gap-2 sm:min-h-7">
            <input v-model="form.isPublic" type="checkbox" class="size-4 rounded border-zinc-300" />
            <span>Public deck</span>
          </label>
        </div>

        <!-- Content Area & File Pick -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <label class="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {{ format === 'crds' ? 'YAML Payload' : 'CSV Text' }}
            </label>
            <input
              ref="fileInput"
              type="file"
              accept=".yaml,.yml,.csv,.txt"
              class="hidden"
              @change="handleFileChange"
            />
            <UButton
              type="button"
              variant="outline"
              color="neutral"
              size="xs"
              class="min-h-11 sm:min-h-7"
              icon="i-lucide-upload"
              @click="handleFileButtonClick"
            >
              Choose File
            </UButton>
          </div>

          <textarea
            v-model="form.content"
            rows="6"
            :placeholder="
              format === 'crds'
                ? '# crds YAML format\ndeck:\n  title: French A1\n  lang: fra\ncards:\n  - front: bonjour\n    back: hello\n'
                : 'front,back,tags,accepted_answers\nbonjour,hello,greeting,hi\nmerci,thank you,courtesy,\n'
            "
            class="w-full rounded-lg border border-zinc-300 bg-surface-canvas p-3 font-mono text-xs text-zinc-900 focus:border-accent-primary focus:outline-none dark:border-zinc-700 dark:text-zinc-100"
          />
        </div>

        <div class="flex justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            class="min-h-11"
            @click="emit('update:open', false)"
          >
            Cancel
          </UButton>
          <UButton
            type="submit"
            color="primary"
            class="min-h-11 px-5 font-semibold"
            :loading="isSubmitting"
          >
            Import
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
