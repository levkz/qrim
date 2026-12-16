<script setup lang="ts">
import { useCapabilities } from '~/composables/use-capabilities';
import { useSession } from '~/composables/use-session';
import { useWorkspaceStore } from '~/stores/workspace';

const workspace = useWorkspaceStore();
const { user, isAuthenticated, signOut } = useSession();
const { capabilities, isPending, isError, error } = useCapabilities();
</script>

<template>
  <main>
    <header>
      <h1>Qrim</h1>
      <p>Language learning platform</p>
      <nav>
        <NuxtLink v-if="!isAuthenticated" to="/login">Sign In</NuxtLink>
        <template v-else>
          <span>Signed in as {{ user?.name }}</span>
          <NuxtLink to="/app/settings">Settings</NuxtLink>
          <button type="button" @click="signOut()">Sign Out</button>
        </template>
      </nav>
    </header>

    <section aria-labelledby="workspace-heading">
      <h2 id="workspace-heading">Workspace State</h2>
      <p>Compose mode: {{ workspace.composeEnabled ? 'enabled' : 'disabled' }}</p>
      <p>Theory drawer: {{ workspace.theoryDrawerOpen ? 'open' : 'closed' }}</p>
      <p v-if="workspace.activeTheoryRef !== null">
        Active theory ref: {{ workspace.activeTheoryRef }}
      </p>
      <div>
        <button type="button" @click="workspace.toggleCompose()">Toggle Compose</button>
        <button type="button" @click="workspace.openTheory('intro')">Open Intro Theory</button>
      </div>
    </section>

    <section aria-labelledby="capabilities-heading">
      <h2 id="capabilities-heading">API Capabilities</h2>
      <p v-if="isPending">Loading capabilities…</p>
      <p v-else-if="isError">
        Unable to load capabilities: {{ error?.message ?? 'Unknown error' }}
      </p>
      <pre v-else-if="capabilities !== undefined">{{ JSON.stringify(capabilities, null, 2) }}</pre>
    </section>
  </main>
</template>
