<script setup lang="ts">
import type { ProseMirrorAttrValue } from '@qrim/markdown';
import { computed, ref } from 'vue';
import { getStringAttr, sanitizeUrl } from '../types';

const props = defineProps<{
  attrs: Readonly<Record<string, ProseMirrorAttrValue>> | undefined;
}>();

const audioEl = ref<HTMLAudioElement | null>(null);
const isPlaying = ref(false);
const transcriptOpen = ref(false);
const currentTime = ref(0);
const duration = ref(0);
const hasLoadError = ref(false);

const ASSET_PATH_RE = /^[a-zA-Z0-9./_-]+\.(vtt|srt|json|txt)$/i;

const safeSrc = computed(() => sanitizeUrl(getStringAttr(props.attrs, 'src')));
const transcript = computed(() => {
  const raw = getStringAttr(props.attrs, 'transcript');
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || ASSET_PATH_RE.test(trimmed)) {
    return null;
  }
  return trimmed;
});
const title = computed(
  () => getStringAttr(props.attrs, 'title') ?? getStringAttr(props.attrs, 'label'),
);
const speaker = computed(() => getStringAttr(props.attrs, 'speaker'));

const headingText = computed(() => {
  if (title.value && title.value.length > 0) {
    return title.value;
  }
  if (speaker.value && speaker.value.length > 0) {
    const first = speaker.value.charAt(0).toUpperCase();
    return `Audio — ${first}${speaker.value.slice(1)}`;
  }
  return 'Listening clip';
});

function formatSeconds(total: number): string {
  if (!Number.isFinite(total) || total < 0) {
    return '0:00';
  }
  const mins = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

async function togglePlayback(): Promise<void> {
  const el = audioEl.value;
  if (!el || !safeSrc.value || hasLoadError.value) {
    return;
  }
  if (isPlaying.value) {
    el.pause();
    isPlaying.value = false;
    return;
  }
  try {
    await el.play();
    isPlaying.value = true;
  } catch {
    isPlaying.value = false;
    hasLoadError.value = true;
  }
}

function handleTimeUpdate(): void {
  if (audioEl.value) {
    currentTime.value = audioEl.value.currentTime;
  }
}

function handleLoadedMetadata(): void {
  if (audioEl.value) {
    duration.value = audioEl.value.duration;
  }
}

function handleEnded(): void {
  isPlaying.value = false;
  currentTime.value = 0;
}

function handleError(): void {
  isPlaying.value = false;
  hasLoadError.value = true;
}

function handleSeek(event: Event): void {
  const target = event.target as HTMLInputElement;
  const next = Number(target.value);
  if (audioEl.value && Number.isFinite(next)) {
    audioEl.value.currentTime = next;
    currentTime.value = next;
  }
}
</script>

<template>
  <figure
    data-qrim-audio-block
    :aria-label="headingText"
    class="rounded-xl border border-zinc-200/80 bg-surface-subtle p-3.5 dark:border-zinc-800/80"
  >
    <audio
      v-if="safeSrc"
      ref="audioEl"
      :src="safeSrc"
      preload="none"
      @timeupdate="handleTimeUpdate"
      @loadedmetadata="handleLoadedMetadata"
      @ended="handleEnded"
      @pause="isPlaying = false"
      @play="isPlaying = true"
      @error="handleError"
    />

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        :disabled="!safeSrc || hasLoadError"
        :aria-label="isPlaying ? 'Pause audio' : 'Play audio'"
        class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-accent-primary text-white transition-opacity hover:opacity-90 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
        @click="togglePlayback"
      >
        <svg
          v-if="!isPlaying"
          aria-hidden="true"
          class="size-4 translate-x-0.5"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <polygon points="6 4 20 12 6 20 6 4" />
        </svg>
        <svg
          v-else
          aria-hidden="true"
          class="size-4"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <rect x="6" y="4" width="4" height="16" rx="1" />
          <rect x="14" y="4" width="4" height="16" rx="1" />
        </svg>
      </button>

      <div class="min-w-0 flex-1 space-y-1">
        <p class="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
          {{ headingText }}
        </p>

        <div v-if="safeSrc && !hasLoadError" class="flex items-center gap-2">
          <input
            type="range"
            min="0"
            :max="duration > 0 ? duration : 100"
            step="0.1"
            :value="currentTime"
            :disabled="duration <= 0"
            aria-label="Audio playback position"
            class="h-1.5 flex-1 cursor-pointer accent-accent-primary disabled:opacity-40"
            @input="handleSeek"
          />
          <span class="shrink-0 font-mono text-xs text-zinc-500 dark:text-zinc-400">
            {{ formatSeconds(currentTime) }} / {{ formatSeconds(duration) }}
          </span>
        </div>

        <p v-else class="text-xs text-zinc-500 dark:text-zinc-400">
          Audio clip unavailable.
        </p>
      </div>

      <button
        v-if="transcript"
        type="button"
        :aria-expanded="transcriptOpen"
        class="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-zinc-200/90 bg-surface-card px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-accent-primary dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        @click="transcriptOpen = !transcriptOpen"
      >
        {{ transcriptOpen ? 'Hide Transcript' : 'Transcript' }}
      </button>
    </div>

    <p
      v-if="transcript && transcriptOpen"
      class="mt-3 rounded-lg border border-zinc-200/80 bg-surface-card p-3 font-reading text-sm leading-relaxed text-zinc-800 dark:border-zinc-800 dark:text-zinc-200"
    >
      {{ transcript }}
    </p>
  </figure>
</template>
