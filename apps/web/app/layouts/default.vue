<template>
  <div class="min-h-dvh bg-surface-canvas text-zinc-900 dark:text-zinc-100">
    <header class="border-b border-zinc-200/80 bg-surface-card/80 backdrop-blur dark:border-zinc-800/80">
      <div class="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        <NuxtLink
          to="/"
          class="flex min-h-11 items-center gap-2 font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
        >
          <span class="text-accent-primary">Qrim</span>
        </NuxtLink>

        <nav aria-label="Primary" class="flex items-center gap-2">
          <UButton to="/app/settings" variant="ghost" color="neutral" class="min-h-11">
            Workspace
          </UButton>
          <UButton to="/login" variant="soft" color="primary" class="min-h-11">
            Sign In
          </UButton>
        </nav>
      </div>
    </header>

    <main class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <slot />
    </main>
  </div>
</template>
