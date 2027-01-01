<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { SyncBadgeState } from '~/components/ui/SyncStatusBadge.vue';
import SyncStatusBadge from '~/components/ui/SyncStatusBadge.vue';
import { useReviewQueue } from '~/composables/use-review-queue';

type NavItem = {
  label: string;
  to: string;
  icon: string;
  desktopOnly?: boolean;
};

const route = useRoute();
const railCollapsed = ref(false);
const { syncState, flushNow } = useReviewQueue();
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);

function updateOnlineStatus(): void {
  isOnline.value = navigator.onLine;
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('online', updateOnlineStatus);
    window.addEventListener('offline', updateOnlineStatus);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', updateOnlineStatus);
    window.removeEventListener('offline', updateOnlineStatus);
  }
});

const syncBadgeState = computed<SyncBadgeState>(() => {
  const s = syncState.value;
  if (!isOnline.value) {
    return { status: 'offline', pendingCount: s.pendingCount };
  }
  if (s.status === 'syncing') {
    return { status: 'syncing', pendingCount: s.pendingCount };
  }
  if (s.status === 'error') {
    return { status: 'error', pendingCount: s.pendingCount, message: s.message };
  }
  if (s.pendingCount > 0) {
    return { status: 'pending', pendingCount: s.pendingCount };
  }
  return { status: 'synced' };
});

const primaryNav: ReadonlyArray<NavItem> = [
  { label: 'Today', to: '/app', icon: 'i-lucide-calendar-check' },
  { label: 'Courses', to: '/app/courses', icon: 'i-lucide-book-open' },
  { label: 'Decks', to: '/app/decks', icon: 'i-lucide-layers' },
  {
    label: 'Loadouts',
    to: '/app/loadouts',
    icon: 'i-lucide-sliders-horizontal',
    desktopOnly: true,
  },
  { label: 'Stats', to: '/app/stats', icon: 'i-lucide-bar-chart-3' },
];

const mobileNav = computed(() => primaryNav.filter((item) => !item.desktopOnly));

const railWidthClass = computed(() => (railCollapsed.value ? 'w-16' : 'w-[220px]'));

function isActive(target: string): boolean {
  if (target === '/app') {
    return route.path === '/app';
  }
  return route.path.startsWith(target);
}
</script>

<template>
  <div class="flex min-h-dvh bg-surface-canvas text-zinc-900 dark:text-zinc-100">
    <!-- Desktop / Tablet Left Navigation Rail (>= 768px) -->
    <aside
      :class="railWidthClass"
      aria-label="Workspace navigation"
      class="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-zinc-200/80 bg-surface-card transition-[width] duration-150 md:flex dark:border-zinc-800/80"
    >
      <div class="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200/70 px-3 dark:border-zinc-800/70">
        <NuxtLink
          v-if="!railCollapsed"
          to="/app"
          class="flex min-h-11 items-center px-2 font-semibold tracking-tight text-accent-primary"
        >
          Qrim
        </NuxtLink>
        <UButton
          :icon="railCollapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'"
          :aria-label="railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'"
          variant="ghost"
          color="neutral"
          class="min-h-11 min-w-11"
          @click="railCollapsed = !railCollapsed"
        />
      </div>

      <nav class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        <UButton
          v-for="item in primaryNav"
          :key="item.to"
          :to="item.to"
          :icon="item.icon"
          :variant="isActive(item.to) ? 'soft' : 'ghost'"
          :color="isActive(item.to) ? 'primary' : 'neutral'"
          :aria-label="railCollapsed ? item.label : undefined"
          class="min-h-11 shrink-0 justify-start"
          :class="railCollapsed ? 'justify-center px-0' : ''"
        >
          <span v-if="!railCollapsed">{{ item.label }}</span>
        </UButton>
      </nav>

      <div class="shrink-0 space-y-2 border-t border-zinc-200/70 p-2 dark:border-zinc-800/70">
        <div v-if="!railCollapsed" class="px-1">
          <SyncStatusBadge :state="syncBadgeState" @flush="flushNow" />
        </div>
        <UButton
          to="/app/settings"
          icon="i-lucide-settings"
          :variant="isActive('/app/settings') ? 'soft' : 'ghost'"
          :color="isActive('/app/settings') ? 'primary' : 'neutral'"
          :aria-label="railCollapsed ? 'Settings' : undefined"
          class="min-h-11 w-full justify-start"
          :class="railCollapsed ? 'justify-center px-0' : ''"
        >
          <span v-if="!railCollapsed">Settings</span>
        </UButton>
      </div>
    </aside>

    <!-- Main Content Area -->
    <div class="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
      <!-- Mobile Top Bar (< 768px) -->
      <header
        class="flex h-14 items-center justify-between border-b border-zinc-200/80 bg-surface-card/90 px-4 backdrop-blur md:hidden dark:border-zinc-800/80"
      >
        <NuxtLink to="/app" class="flex min-h-11 items-center font-semibold text-accent-primary">
          Qrim
        </NuxtLink>
        <div class="flex items-center gap-2">
          <SyncStatusBadge :state="syncBadgeState" @flush="flushNow" />
          <UButton
            to="/app/settings"
            icon="i-lucide-settings"
            aria-label="Settings"
            variant="ghost"
            color="neutral"
            class="min-h-11 min-w-11"
          />
        </div>
      </header>

      <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6">
        <slot />
      </main>
    </div>

    <!-- Mobile Thumb-Reachable Bottom Navigation Bar (< 768px) -->
    <nav
      aria-label="Mobile workspace navigation"
      class="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-zinc-200/80 bg-surface-card/95 backdrop-blur md:hidden dark:border-zinc-800/80"
    >
      <NuxtLink
        v-for="item in mobileNav"
        :key="item.to"
        :to="item.to"
        class="flex min-h-11 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-medium transition-colors"
        :class="
          isActive(item.to)
            ? 'text-accent-primary'
            : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
        "
      >
        <UIcon :name="item.icon" class="size-5" />
        <span>{{ item.label }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>
